// Vermont ski areas.
//
// GUESS: coordinates and elevations are approximate (from public trail maps /
// Wikipedia-level data) and should be double-checked. The forecast is pulled
// at the SUMMIT elevation, because that is where snow vs. rain matters most.
//
// "spine" splits Vermont's Green Mountains into the two groups Berton asked
// for. GUESS: Killington, Pico and Middlebury are often called "central"
// Vermont; they are grouped with the south here. Move them if you prefer.

window.MOUNTAINS = [
  // ---------- Northern spine ----------
  { id: "jay",        name: "Jay Peak",            spine: "north", lat: 44.9379, lon: -72.5045, summitFt: 3968, baseFt: 1815, nwsOffice: "BTV" },
  { id: "smuggs",     name: "Smugglers' Notch",    spine: "north", lat: 44.5883, lon: -72.7900, summitFt: 3640, baseFt: 1030, nwsOffice: "BTV" },
  { id: "stowe",      name: "Stowe",               spine: "north", lat: 44.5303, lon: -72.7814, summitFt: 3625, baseFt: 1559, nwsOffice: "BTV" },
  { id: "bolton",     name: "Bolton Valley",       spine: "north", lat: 44.4217, lon: -72.8495, summitFt: 3150, baseFt: 2100, nwsOffice: "BTV" },
  { id: "burke",      name: "Burke Mountain",      spine: "north", lat: 44.5871, lon: -71.9236, summitFt: 3267, baseFt: 1271, nwsOffice: "BTV" },
  { id: "mrg",        name: "Mad River Glen",      spine: "north", lat: 44.2022, lon: -72.9176, summitFt: 3637, baseFt: 1600, nwsOffice: "BTV" },
  { id: "sugarbush",  name: "Sugarbush",           spine: "north", lat: 44.1359, lon: -72.8944, summitFt: 4083, baseFt: 1483, nwsOffice: "BTV" },

  // ---------- Southern spine ----------
  { id: "snowbowl",   name: "Middlebury Snow Bowl", spine: "south", lat: 43.9395, lon: -72.9578, summitFt: 2650, baseFt: 1620, nwsOffice: "BTV" },
  { id: "pico",       name: "Pico",                spine: "south", lat: 43.6617, lon: -72.8423, summitFt: 3967, baseFt: 2000, nwsOffice: "BTV" },
  { id: "killington", name: "Killington",          spine: "south", lat: 43.6045, lon: -72.8201, summitFt: 4241, baseFt: 1165, nwsOffice: "BTV" },
  { id: "okemo",      name: "Okemo",               spine: "south", lat: 43.4017, lon: -72.7170, summitFt: 3344, baseFt: 1144, nwsOffice: "ALY" },
  { id: "bromley",    name: "Bromley",             spine: "south", lat: 43.2276, lon: -72.9389, summitFt: 3284, baseFt: 1950, nwsOffice: "ALY", labelLeft: true },
  { id: "magic",      name: "Magic Mountain",      spine: "south", lat: 43.2014, lon: -72.7731, summitFt: 2850, baseFt: 1350, nwsOffice: "ALY" },
  { id: "stratton",   name: "Stratton",            spine: "south", lat: 43.1134, lon: -72.9081, summitFt: 3875, baseFt: 1872, nwsOffice: "ALY" },
  { id: "mountsnow",  name: "Mount Snow",          spine: "south", lat: 42.9602, lon: -72.9204, summitFt: 3600, baseFt: 1900, nwsOffice: "ALY" },
];
