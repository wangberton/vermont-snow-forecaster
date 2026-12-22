// Background map views the user can flip between. All free, no API keys.
//
// To add a view, add an entry here; the buttons are built from this list.
// Two things to know when picking a provider:
//  - Esri and USGS tile URLs are {z}/{y}/{x}, not the usual {z}/{x}/{y}.
//  - Avoid these two: CARTO now stamps "API KEY REQUIRED" on keyless tiles, and
//    tile.openstreetmap.org requires a Referer header, which browsers don't
//    send when index.html is opened by double-clicking.
(function () {
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
  const USGS = "https://basemap.nationalmap.gov/arcgis/rest/services";

  const USGS_CREDIT = '<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>';

  // nativeZoom = deepest zoom the provider has; past it Leaflet enlarges tiles.
  // overlays = optional see-through layers (roads, names) drawn on top.
  window.VSF_BASEMAPS = [
    { id: "driving", label: "Driving", title: "Roads, route numbers and towns",
      url: `${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`, nativeZoom: 17,
      credit: 'Tiles © <a href="https://www.esri.com">Esri</a>, HERE, Garmin, USGS, NGA, EPA, USDA, NPS' },
    { id: "topo", label: "Topographic", title: "USGS contour lines and elevations",
      url: `${USGS}/USGSTopo/MapServer/tile/{z}/{y}/{x}`, nativeZoom: 16, credit: USGS_CREDIT },
    { id: "satellite", label: "Satellite", title: "Aerial and satellite photos",
      url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, nativeZoom: 17,
      credit: 'Imagery © <a href="https://www.esri.com">Esri</a>, Maxar, Earthstar Geographics, GIS User Community' },
    { id: "hybrid", label: "Hybrid", title: "Satellite photos with roads and place names",
      url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, nativeZoom: 17,
      overlays: [
        `${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`,
        `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`,
      ],
      credit: 'Imagery © <a href="https://www.esri.com">Esri</a>, Maxar, Earthstar Geographics, GIS User Community' },
    { id: "simple", label: "Simple", title: "Plain light map, so scores stand out",
      url: `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, nativeZoom: 16,
      overlays: [`${ESRI}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`],
      credit: 'Tiles © <a href="https://www.esri.com">Esri</a>, HERE, Garmin, © OpenStreetMap contributors' },
  ];
})();
