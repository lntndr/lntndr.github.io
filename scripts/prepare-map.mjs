// Draws the map of central Italy for "Tempo degli uomini, tempo del cielo" as a static SVG, from the ISTAT
// generalised boundaries (CC BY 4.0, https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/).
// The shapefiles are downloaded once by hand and never committed; the page gets only the SVG, with no requests.
// The places are HTML laid over the SVG, at percentages of its size, so their dot and text keep the site's sizes
// at any width of the map.
// Usage: npm run map:prepare -- Reg01012026_g_WGS84.shp Com01012026_g_WGS84.shp src/_includes/mappe/centro-italia.html
// ISTAT data are in WGS84 UTM 32N (metres), already a fine projection for Italy: the script only scales and clips.
import { writeFileSync } from "node:fs";
import { geoIdentity, geoPath } from "d3-geo";
import { read, open } from "shapefile";
import { topology } from "topojson-server";
import { presimplify, simplify } from "topojson-simplify";
import { merge, mesh } from "topojson-client";

const [regions, comuni, output] = process.argv.slice(2);
if (!regions || !comuni || !output) {
  console.error("Uso: npm run map:prepare -- Reg….shp Com….shp src/_includes/mappe/centro-italia.html");
  process.exit(1);
}

// The frame, in UTM 32N metres: a low band (3:1) across central Italy, from the Tyrrhenian to the Adriatic,
// with Città della Pieve and Rome near the middle. West and east stop short of Corsica and Croatia,
// which ISTAT does not draw and would show as sea.
const frame = { west: 560000, east: 1040000, south: 4630000, north: 4790000 };
const width = 1200;
const height = Math.round((width * (frame.north - frame.south)) / (frame.east - frame.west));
// Smallest triangle kept by the simplification, in square metres: about a pixel at this scale.
const minArea = ((frame.east - frame.west) / width) ** 2;

const places = [
  { code: 54012, name: "Città della Pieve", side: "ovest" },
  { code: 58091, name: "Roma", side: "est" },
];

const dbf = (shp) => shp.replace(/\.shp$/, ".dbf");
const regionCollection = await read(regions, dbf(regions), { encoding: "utf-8" });

const points = [];
const source = await open(comuni, dbf(comuni), { encoding: "utf-8" });
for (let item = await source.read(); !item.done; item = await source.read()) {
  const place = places.find((p) => p.code === item.value.properties.PRO_COM);
  if (place) points.push({ ...place, centroid: geoPath(geoIdentity()).centroid(item.value) });
}
if (points.length !== places.length) {
  console.error("Comuni non trovati: controlla i codici PRO_COM.");
  process.exit(1);
}

const topo = simplify(presimplify(topology({ regions: regionCollection }, 1e6)), minArea);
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
const html = `<svg class="mappa__svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="mappa-centro-italia">
<title id="mappa-centro-italia">${title}</title>
<rect class="mappa__mare" width="${width}" height="${height}"/>
<path class="mappa__terra" d="${path(land)}"/>
<path class="mappa__confini" vector-effect="non-scaling-stroke" d="${path(borders)}"/>
<path class="mappa__costa" vector-effect="non-scaling-stroke" d="${path(coast)}"/>
</svg>
<div class="mappa__luoghi" aria-hidden="true">
${points
  .map(({ name, side, centroid }) => {
    const [x, y] = projection(centroid);
    return `<span class="mappa__luogo" data-lato="${side}" style="--x: ${percent(x, width)}; --y: ${percent(y, height)}">${name}</span>`;
  })
  .join("\n")}
</div>
`;
writeFileSync(output, html);
console.log(`${output}: ${width}×${height}, ${Math.round(html.length / 1024)} KB.`);
