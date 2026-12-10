import { environment } from 'src/environments/environment';

// Experimental: with `mapProvider: 'maplibre'` in the runtime settings (MAP_PROVIDER in the image),
// every map is drawn with MapLibre GL JS and open map data, and the app neither loads Google Maps
// nor talks to Mapbox. Anything else keeps the default: Mapbox for plots, Google Maps elsewhere.
export function useMaplibre(): boolean {
  return (environment.mapProvider || '').trim().toLowerCase() === 'maplibre';
}

// OpenStreetMap's standard raster tiles. They need no key, but the OpenStreetMap tile usage policy
// limits them to light use: a deployment with real traffic sets MAPLIBRE_STYLE_URL to its own
// style or tile provider.
const OSM_RASTER_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    }
  },
  layers: [
    { id: 'osm', type: 'raster', source: 'osm' }
  ]
};

// The MapLibre style for the default view: the configured style URL, or OpenStreetMap.
export function maplibreDefaultStyle(): any {
  return environment.maplibreStyleUrl || OSM_RASTER_STYLE;
}

// The MapLibre style for the satellite view, or null when none is configured: there is no open
// satellite imagery we could default to, so the view is only offered when a style is set.
export function maplibreSatelliteStyle(): any {
  return environment.maplibreSatelliteStyleUrl || null;
}

// MapLibre is loaded on demand, so a default build does not ship it in the main bundle.
export function loadMaplibre(): Promise<any> {
  return import('maplibre-gl').then(lib => (lib as any).Map ? lib : (lib as any).default);
}
