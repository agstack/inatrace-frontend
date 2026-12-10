import {
  AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, DoCheck, ElementRef, EventEmitter, Input, NgZone,
  OnDestroy, Output, ViewChild
} from '@angular/core';
import { loadMaplibre, maplibreDefaultStyle } from '../map-provider';

export interface LatLng {
  lat: number;
  lng: number;
}

// The marker shape the Google Maps pages already use: a position, an optional label drawn on the
// pin, and an optional text shown in a popup when the pin is clicked.
export interface MaplibreViewMarker {
  position: LatLng;
  label?: string | { text?: string };
  infoText?: string;
}

// Shaped like google.maps.MapMouseEvent where the pages read it (event.latLng.lat(), .lng(),
// .toJSON()), so their existing handlers work unchanged with either provider.
export interface MaplibreLatLngEvent {
  latLng: { lat(): number; lng(): number; toJSON(): LatLng };
}

export interface MaplibreMarkerDragEvent {
  index: number;
  event: MaplibreLatLngEvent;
}

const PATH_SOURCE = 'ina_view_path';
const PATH_COLOR = '#25265E';

// Google Maps pages fit their markers into a box at least this many degrees around their center,
// so a single pin is not shown at the maximum zoom.
const MIN_FIT_OFFSET = 0.02;

/**
 * Experimental MapLibre stand-in for the @angular/google-maps maps (markers, an optional dashed
 * path, clicks), used when the MapLibre map provider is configured. See map-provider.ts.
 */
@Component({
  selector: 'app-maplibre-view',
  templateUrl: './maplibre-view.component.html',
  styleUrls: ['./maplibre-view.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class MaplibreViewComponent implements AfterViewInit, DoCheck, OnDestroy {

  @Input()
  height = '380px';

  @Input()
  markers: MaplibreViewMarker[] = [];

  // 'pin' draws a labelled pin; 'dot' a small dot, as the journey maps use.
  @Input()
  markerStyle: 'pin' | 'dot' = 'pin';

  @Input()
  draggable = false;

  // Drawn as a dashed line, in order.
  @Input()
  path: LatLng[] = [];

  @Input()
  center: LatLng = { lat: 5.274054, lng: 21.514503 };

  @Input()
  zoom = 2;

  // Pages that drop a pin on double-click turn double-click zoom off.
  @Input()
  doubleClickZoom = true;

  @Output()
  mapClick = new EventEmitter<MaplibreLatLngEvent>();

  @Output()
  mapDblclick = new EventEmitter<MaplibreLatLngEvent>();

  @Output()
  markerRightclick = new EventEmitter<number>();

  @Output()
  markerDragend = new EventEmitter<MaplibreMarkerDragEvent>();

  @ViewChild('mapContainer')
  mapContainer: ElementRef<HTMLElement>;

  mapUnavailable = false;

  private gl: any;
  private map: any;
  private loaded = false;
  private destroyed = false;
  private renderedMarkers: any[] = [];
  private renderedKey: string = null;

  // Fit once the map first has something to show (data loaded by the page); afterwards, and once
  // the user has worked on the map, only when the page asks, so adding a pin does not move the map
  // under the user.
  private fittedWithContent = false;
  private userInteracted = false;
  private fitRequested = false;

  constructor(private ngZone: NgZone,
              private changeDetectorRef: ChangeDetectorRef) {
  }

  ngAfterViewInit(): void {
    this.loadMaplibre().then(gl => {
      if (this.destroyed) {
        return;
      }
      this.gl = gl;
      this.ngZone.runOutsideAngular(() => this.buildMap());
    }).catch(error => this.fail('MapLibre could not be loaded:', error));
  }

  // Pages change their marker arrays in place, so changes are found by content, not by reference.
  ngDoCheck(): void {
    if (!this.loaded) {
      return;
    }
    const key = this.contentKey();
    if (key !== this.renderedKey) {
      this.renderedKey = key;
      this.ngZone.runOutsideAngular(() => this.render());
    }
    if (this.fitRequested || (!this.fittedWithContent && !this.userInteracted && this.points().length > 0)) {
      this.fitRequested = false;
      this.ngZone.runOutsideAngular(() => this.fitToContent());
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.map) {
      const map = this.map;
      this.map = null;
      map.remove();
    }
  }

  // Fits the map to the markers and path on the next check, after the page's changes have
  // reached the inputs.
  fit(): void {
    this.fitRequested = true;
  }

  // Separate so tests can stand in a fake SDK.
  loadMaplibre(): Promise<any> {
    return loadMaplibre();
  }

  private buildMap(): void {
    try {
      this.map = new this.gl.Map({
        container: this.mapContainer.nativeElement,
        style: maplibreDefaultStyle(),
        center: [this.center.lng, this.center.lat],
        zoom: this.zoom,
        doubleClickZoom: this.doubleClickZoom,
        dragRotate: false,
        cooperativeGestures: true
      });
    } catch (error) {
      this.fail('Map could not be initialised:', error);
      return;
    }
    this.map.touchZoomRotate?.disableRotation();
    this.map.addControl(new this.gl.NavigationControl({ showCompass: false }));

    this.map.on('click', e => {
      if (!this.fromMarker(e)) {
        this.userEvent(() => this.mapClick.emit(this.toEvent(e.lngLat)));
      }
    });
    this.map.on('dblclick', e => {
      if (!this.fromMarker(e)) {
        this.userEvent(() => this.mapDblclick.emit(this.toEvent(e.lngLat)));
      }
    });
    this.map.on('load', () => {
      this.map.addSource(PATH_SOURCE, { type: 'geojson', data: this.pathGeoJson() });
      this.map.addLayer({
        id: PATH_SOURCE,
        type: 'line',
        source: PATH_SOURCE,
        paint: { 'line-color': PATH_COLOR, 'line-width': 2, 'line-dasharray': [2, 2] }
      });
      this.loaded = true;
      this.renderedKey = this.contentKey();
      this.render();
      this.fitToContent();
    });
    this.map.on('error', event => {
      // A style that fails before it loads leaves an empty frame; a missing tile does not.
      if (!this.loaded && !event?.sourceId && !event?.tile) {
        this.fail('Map could not be started:', event?.error);
      } else {
        console.error(event?.error);
      }
    });
  }

  private fail(message: string, error: any): void {
    console.error(message, error);
    this.ngZone.run(() => {
      if (this.destroyed) {
        return;
      }
      if (this.map) {
        const map = this.map;
        this.map = null;
        map.remove();
      }
      this.loaded = false;
      this.mapUnavailable = true;
      this.changeDetectorRef.detectChanges();
    });
  }

  private render(): void {
    if (!this.map) {
      return;
    }
    this.renderedMarkers.forEach(marker => marker.remove());
    this.renderedMarkers = [];

    (this.markers || []).forEach((item, index) => {
      if (!this.isValid(item?.position)) {
        return;
      }
      const marker = this.createMarker(item, index);
      marker.setLngLat([item.position.lng, item.position.lat]).addTo(this.map);
      this.renderedMarkers.push(marker);
    });

    this.map.getSource(PATH_SOURCE)?.setData(this.pathGeoJson());
  }

  private createMarker(item: MaplibreViewMarker, index: number): any {
    let marker;
    if (this.markerStyle === 'dot') {
      const dot = document.createElement('div');
      dot.className = 'maplibre-view-dot';
      marker = new this.gl.Marker({ element: dot, draggable: this.draggable });
    } else {
      marker = new this.gl.Marker({ color: PATH_COLOR, draggable: this.draggable });
      const labelText = typeof item.label === 'string' ? item.label : item.label?.text;
      if (labelText?.trim()) {
        const label = document.createElement('span');
        label.className = 'maplibre-view-label';
        label.textContent = labelText;
        marker.getElement().appendChild(label);
      }
    }

    if (item.infoText?.trim()) {
      // Text, not HTML: names come from user input.
      marker.setPopup(new this.gl.Popup({ offset: 25, closeButton: false }).setText(item.infoText));
    }

    marker.getElement().addEventListener('contextmenu', (event: MouseEvent) => {
      event.preventDefault();
      this.userEvent(() => this.markerRightclick.emit(index));
    });

    marker.on('dragend', () => {
      const lngLat = marker.getLngLat();
      this.userEvent(() => this.markerDragend.emit({ index, event: this.toEvent(lngLat) }));
    });

    return marker;
  }

  private userEvent(emit: () => void): void {
    this.userInteracted = true;
    this.ngZone.run(emit);
  }

  private fitToContent(): void {
    if (!this.map) {
      return;
    }
    const points = this.points();
    if (points.length === 0) {
      this.map.jumpTo({ center: [this.center.lng, this.center.lat], zoom: this.zoom });
      return;
    }
    this.fittedWithContent = true;
    let west = Math.min(...points.map(p => p.lng));
    let east = Math.max(...points.map(p => p.lng));
    let south = Math.min(...points.map(p => p.lat));
    let north = Math.max(...points.map(p => p.lat));
    const centerLng = (west + east) / 2;
    const centerLat = (south + north) / 2;
    west = Math.min(west, centerLng - MIN_FIT_OFFSET);
    east = Math.max(east, centerLng + MIN_FIT_OFFSET);
    south = Math.max(-90, Math.min(south, centerLat - MIN_FIT_OFFSET));
    north = Math.min(90, Math.max(north, centerLat + MIN_FIT_OFFSET));
    this.map.fitBounds([[west, south], [east, north]], { padding: 40, animate: false });
  }

  private points(): LatLng[] {
    const markerPoints = (this.markers || []).map(marker => marker?.position);
    return [...markerPoints, ...(this.path || [])].filter(point => this.isValid(point));
  }

  private pathGeoJson(): any {
    const coordinates = (this.path || []).filter(point => this.isValid(point)).map(point => [point.lng, point.lat]);
    return {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: coordinates.length > 1 ? coordinates : [] }
    };
  }

  private contentKey(): string {
    const markers = (this.markers || []).map(marker => [
      marker?.position?.lat, marker?.position?.lng,
      typeof marker?.label === 'string' ? marker.label : marker?.label?.text,
      marker?.infoText
    ]);
    const path = (this.path || []).map(point => [point?.lat, point?.lng]);
    return JSON.stringify([markers, path, this.draggable, this.markerStyle]);
  }

  private isValid(point: LatLng): boolean {
    return point != null
      && typeof point.lat === 'number' && Number.isFinite(point.lat) && point.lat >= -90 && point.lat <= 90
      && typeof point.lng === 'number' && Number.isFinite(point.lng) && point.lng >= -180 && point.lng <= 180;
  }

  // A click on a pin reaches the map too; it must not drop another pin there.
  private fromMarker(event: any): boolean {
    const target = event?.originalEvent?.target as HTMLElement;
    return !!target?.closest?.('.maplibregl-marker');
  }

  private toEvent(lngLat: { lng: number, lat: number }): MaplibreLatLngEvent {
    const lat = lngLat.lat;
    const lng = lngLat.lng;
    return { latLng: { lat: () => lat, lng: () => lng, toJSON: () => ({ lat, lng }) } };
  }

}
