// Draws the map of central Italy for "Tempo degli uomini, tempo del cielo" as a static SVG, from ISTAT data (CC BY 4.0):
// - regions: the generalised boundaries (https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/);
// - towns: the 2011 localities as points (Localita_2011_Point_WGS84), found by comune and name;
// - lakes: the 2011 census sections of the regions in the frame, those with COD_LAGO are lake water
//   (both from https://www.istat.it/notizia/basi-territoriali-e-variabili-censuarie/).
// The shapefiles are downloaded once by hand and never committed; the page gets only the SVG, with no requests.
// The places are HTML laid over the SVG, at percentages of its size, so their dot and text keep the site's sizes
// at any width of the map.
// Usage: npm run map:prepare -- Reg01012026_g_WGS84.shp Localita_2011_Point_WGS84.shp src/_includes/mappe/centro-italia.html \
//   R09_11_WGS84.shp R10_11_WGS84.shp …
// ISTAT data are in WGS84 UTM 32N (metres), already a fine projection for Italy: the script only scales and clips.
import { writeFileSync } from "node:fs";
import { geoIdentity, geoPath } from "d3-geo";
import { read, open } from "shapefile";
import { topology } from "topojson-server";
import { presimplify, simplify } from "topojson-simplify";
import { merge, mesh } from "topojson-client";

const [regions, localities, output, ...sections] = process.argv.slice(2);
if (!regions || !localities || !output || !sections.length) {
  console.error("Uso: npm run map:prepare -- Reg….shp Localita_2011_Point_WGS84.shp src/_includes/mappe/centro-italia.html R…_11_WGS84.shp …");
  process.exit(1);
}

// The frame, in UTM 32N metres: a low band (3:1) across central Italy, from the Tyrrhenian to the Adriatic,
// with Città della Pieve and Rome near the middle. West and east stop short of Corsica and Croatia,
// which ISTAT does not draw and would show as sea.
const frame = { west: 560000, east: 1040000, south: 4630000, north: 4790000 };
const width = 1200;
const height = Math.round((width * (frame.north - frame.south)) / (frame.east - frame.west));
// Smallest triangle kept by the simplification, in square metres: about a pixel at the deepest zoom
// (the page zooms the map on scroll, up to --mappa-zoom in site.css).
const zoom = 3;
const minArea = ((frame.east - frame.west) / width / zoom) ** 2;

// Lakes smaller than this, in square metres, are left out.
const minLake = 1e6;

// Places: the locality with this name (ISTAT's spelling) in the comune PRO_COM; label is what the map shows.
const places = [
  // The focus: the scroll zoom closes in on it.
  { comune: 54012, name: "Città della Pieve", side: "ovest", focus: true },
  // The capital: a ring around its dot, the name in capitals.
  { comune: 58091, name: "Roma", side: "est", rank: "capitale" },
  { comune: 55023, name: "Orvieto", side: "est", minor: true },
  // Minor places, around Città della Pieve: smaller, and shown only as the zoom closes in.
  { comune: 52011, name: "Chiusi", side: "ovest", minor: true },
  { comune: 54009, name: "Castiglione del Lago", side: "ovest", minor: true },
  { comune: 54036, name: "Paciano", side: "ovest", minor: true },
  { comune: 54037, name: "Panicale", side: "est", minor: true },
  { comune: 54040, name: "Piegaro", side: "est", minor: true },
  { comune: 55021, name: "Monteleone d'Orvieto", label: "Monteleone d’Orvieto", side: "est", minor: true },
  { comune: 55011, name: "Fabro", side: "est", minor: true },
  { comune: 54026, name: "Magione", side: "est", minor: true },
];

const dbf = (shp) => shp.replace(/\.shp$/, ".dbf");
const regionCollection = await read(regions, dbf(regions), { encoding: "utf-8" });

const points = [];
const localitySource = await open(localities, dbf(localities), { encoding: "utf-8" });
for (let item = await localitySource.read(); !item.done; item = await localitySource.read()) {
  const { PRO_COM, DENOMINAZI } = item.value.properties;
  const place = places.find((p) => p.comune === PRO_COM && p.name === DENOMINAZI);
  if (place) points.push({ ...place, centroid: item.value.geometry.coordinates });
}
for (const place of places) {
  if (!points.some((p) => p.name === place.name)) {
    console.error(`Località non trovata: ${place.name} (${place.comune}).`);
    process.exit(1);
  }
}

// The lake sections inside the frame.
const planar = geoPath(geoIdentity());
const inFrame = (feature) => {
  const [[x0, y0], [x1, y1]] = planar.bounds(feature);
  return x1 > frame.west && x0 < frame.east && y1 > frame.south && y0 < frame.north;
};
const lakeSections = [];
for (const shp of sections) {
  const source = await open(shp, dbf(shp));
  for (let item = await source.read(); !item.done; item = await source.read()) {
    const section = item.value;
    const { COD_LAGO } = section.properties;
    if (COD_LAGO && inFrame(section)) lakeSections.push({ ...section, properties: { lake: COD_LAGO } });
  }
}

const topo = simplify(presimplify(topology({ regions: regionCollection }, 1e6)), minArea);
// Lakes: the lake sections dissolved by lake, simplified like the land, without the small ones.
const lakeTopo = simplify(
  presimplify(topology({ sections: { type: "FeatureCollection", features: lakeSections } }, 1e6)),
  minArea,
);
const byLake = Map.groupBy(lakeTopo.objects.sections.geometries, (g) => g.properties.lake);
const lakes = {
  type: "MultiPolygon",
  coordinates: [...byLake.values()]
    .map((geometries) => merge(lakeTopo, geometries))
    .filter((lake) => planar.area(lake) >= minLake)
    .flatMap((lake) => lake.coordinates),
};
// Land without holes: enclaves such as the Vatican are not sea. The coast is the outline of the land, drawn as lines
// so that clipping to the frame does not trace the frame itself.
const merged = merge(topo, topo.objects.regions.geometries);
const land = { type: "MultiPolygon", coordinates: merged.coordinates.map(([outer]) => [outer]) };
const coast = { type: "MultiLineString", coordinates: land.coordinates.map(([outer]) => outer) };
const borders = mesh(topo, topo.objects.regions, (a, b) => a !== b);

const projection = geoIdentity()
  .reflectY(true)
  .fitExtent([[0, 0], [width, height]], {
    type: "LineString",
    coordinates: [[frame.west, frame.south], [frame.east, frame.north]],
  })
  .clipExtent([[0, 0], [width, height]]);
const path = geoPath(projection).digits(1);
const percent = (n, total) => `${Math.round((n / total) * 1000) / 10}%`;

const title = "Mappa dell’Italia centrale: Città della Pieve, al confine tra Umbria e Toscana, e Roma più a sud.";
const focus = projection(points.find((p) => p.focus).centroid);
const html = `<div class="mappa__scena" style="--fuoco-x: ${percent(focus[0], width)}; --fuoco-y: ${percent(focus[1], height)}">
<svg class="mappa__svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="mappa-centro-italia">
<title id="mappa-centro-italia">${title}</title>
<rect class="mappa__mare" width="${width}" height="${height}"/>
<path class="mappa__terra" d="${path(land)}"/>
<path class="mappa__laghi" d="${path(lakes)}"/>
<path class="mappa__confini" vector-effect="non-scaling-stroke" d="${path(borders)}"/>
<path class="mappa__costa" vector-effect="non-scaling-stroke" d="${path(coast)}"/>
</svg>
<div class="mappa__luoghi" aria-hidden="true">
${points
  .map(({ name, label = name, side, minor, rank: placeRank, centroid }) => {
    const [x, y] = projection(centroid);
    const rank = minor ? ` data-rango="minore"` : placeRank ? ` data-rango="${placeRank}"` : "";
    return `<span class="mappa__luogo" data-lato="${side}"${rank} style="--x: ${percent(x, width)}; --y: ${percent(y, height)}">${label}</span>`;
  })
  .join("\n")}
</div>
</div>
`;
writeFileSync(output, html);
console.log(`${output}: ${width}×${height}, ${byLake.size} lakes in the frame, ${lakes.coordinates.length} drawn, ${Math.round(html.length / 1024)} KB.`);
for (const { name, centroid } of points) console.log(`  ${name}: ${centroid.map(Math.round).join(", ")}`);
