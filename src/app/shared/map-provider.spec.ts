import { environment } from 'src/environments/environment';
import { maplibreDefaultStyle, maplibreSatelliteStyle, useMaplibre } from './map-provider';

describe('map provider', () => {
  const original = {
    mapProvider: environment.mapProvider,
    maplibreStyleUrl: environment.maplibreStyleUrl,
    maplibreSatelliteStyleUrl: environment.maplibreSatelliteStyleUrl
  };

  afterEach(() => Object.assign(environment, original));

  it('keeps Mapbox and Google Maps unless MapLibre is configured', () => {
    for (const value of ['', 'mapbox', 'google', 'maplibre-gl']) {
      environment.mapProvider = value;
      expect(useMaplibre()).withContext(value).toBeFalse();
    }
  });

  it('uses MapLibre when configured, ignoring case and spaces', () => {
    for (const value of ['maplibre', ' MapLibre ']) {
      environment.mapProvider = value;
      expect(useMaplibre()).withContext(value).toBeTrue();
    }
  });

  it('defaults to OpenStreetMap and offers no satellite style', () => {
    environment.maplibreStyleUrl = '';
    environment.maplibreSatelliteStyleUrl = '';
    expect(maplibreDefaultStyle().sources.osm.tiles[0]).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(maplibreSatelliteStyle()).toBeNull();
  });

  it('uses the configured style URLs', () => {
    environment.maplibreStyleUrl = 'https://tiles.example.org/default.json';
    environment.maplibreSatelliteStyleUrl = 'https://tiles.example.org/satellite.json';
    expect(maplibreDefaultStyle()).toBe('https://tiles.example.org/default.json');
    expect(maplibreSatelliteStyle()).toBe('https://tiles.example.org/satellite.json');
  });
});
