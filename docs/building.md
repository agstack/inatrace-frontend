# Building

Producing a production build and a Docker image.

The production build is `npm run build:prod`, with Node 26. It writes the static site to
`dist/`. The version shown in the app comes from `src/environments/version.ts`, `dev` by
default; CI sets it from the release tag.

## Docker image

Official images are published to `ghcr.io/agstack/inatrace-frontend` by CI. See
[RELEASE.md](../RELEASE.md) for the tags and the release process.

### Building

```
docker build --build-arg REVISION=<version> -t inatrace-frontend .
```

The build runs `npm ci` and the production build in a Node container, so it needs
neither Node nor npm on the host. The result is served by nginx, running as a non-root
user on port **8080**.

### Running

The image is configured at start, from environment variables, so the same image serves
any environment:

```
docker run -p 8080:8080 \
  -e ENVIRONMENT_NAME=PROD \
  -e APP_BASE_URL=https://inatrace.example.org \
  -e QR_CODE_BASE_PATH=q-cd \
  -e RELATIVE_FILE_UPLOAD_URL=/api/common/document \
  -e RELATIVE_FILE_UPLOAD_URL_MANUAL_TYPE=/api/common/document \
  -e RELATIVE_IMAGE_UPLOAD_URL=/api/common/image \
  -e RELATIVE_IMAGE_UPLOAD_URL_ALL_SIZES=/api/common/image \
  inatrace-frontend
```

| Variable | Meaning |
|---|---|
| `ENVIRONMENT_NAME` | Name of the environment, such as `PROD` or `TEST` |
| `APP_BASE_URL` | Public URL of the application |
| `QR_CODE_BASE_PATH` | Path of QR code links, usually `q-cd` |
| `RELATIVE_FILE_UPLOAD_URL`, `RELATIVE_FILE_UPLOAD_URL_MANUAL_TYPE` | Backend document upload path, usually `/api/common/document` |
| `RELATIVE_IMAGE_UPLOAD_URL`, `RELATIVE_IMAGE_UPLOAD_URL_ALL_SIZES` | Backend image upload path, usually `/api/common/image` |
| `GOOGLE_MAPS_API_KEY` | Google Maps API key |
| `MAPBOX_ACCESS_TOKEN` | Mapbox token; the plot map does not draw without it |
| `MAP_PROVIDER` | Experimental: `maplibre` draws every map with MapLibre and open map data instead of Mapbox and Google Maps; empty keeps Mapbox and Google Maps. See [Open-source maps](#open-source-maps-experimental) |
| `MAPLIBRE_STYLE_URL` | With `MAP_PROVIDER=maplibre`: URL of the MapLibre style for the maps; empty uses OpenStreetMap's standard tiles |
| `MAPLIBRE_SATELLITE_STYLE_URL` | With `MAP_PROVIDER=maplibre`: URL of a MapLibre style for the plot map's satellite view; empty hides the view |
| `TOKEN_FOR_PUBLIC_LOG_ROUTE` | Token for the public request log route, matching the backend's `INATrace.requestLog.token` |
| `BEYCO_AUTH_URL`, `BEYCO_CLIENT_ID` | Beyco integration, optional |

Unset variables become empty strings. The application calls the backend at `/api` on
the same host, so a reverse proxy in front of both must route `/api` to the backend.

## Open-source maps (experimental)

By default the plot map uses Mapbox (`MAPBOX_ACCESS_TOKEN`) and the other maps (facilities,
locations, product origins and journeys, scan statistics) use Google Maps
(`GOOGLE_MAPS_API_KEY`). Setting `MAP_PROVIDER=maplibre` replaces both with
[MapLibre GL JS](https://maplibre.org/), an open-source library: the application then loads
neither Google Maps nor anything from Mapbox, and needs neither key. This is experimental
and off unless set.

The maps draw the tiles of the MapLibre style in `MAPLIBRE_STYLE_URL`. Without one they use
OpenStreetMap's standard tiles, which need no key but are meant for light use only (see the
[tile usage policy](https://operations.osmfoundation.org/policies/tiles/)); a deployment
with real traffic points `MAPLIBRE_STYLE_URL` at its own tile server or a provider's style.
There is no open satellite imagery to default to, so the plot map's satellite view is
offered only when `MAPLIBRE_SATELLITE_STYLE_URL` is set.

This covers the maps only: the web fonts still come from Google Fonts, and Google Analytics
still loads once a user accepts the cookies.

```
docker run -p 8080:8080 \
  -e MAP_PROVIDER=maplibre \
  -e MAPLIBRE_STYLE_URL=https://tiles.example.org/styles/streets.json \
  ...
  inatrace-frontend
```

The maps work as with Google Maps: double-click drops a pin, a pin can be dragged, right-click
removes it, and clicking it shows its name.
