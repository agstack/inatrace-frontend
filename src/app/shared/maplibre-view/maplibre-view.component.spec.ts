import { ChangeDetectionStrategy, Component, NO_ERRORS_SCHEMA, provideZoneChangeDetection, ViewChild } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { MaplibreViewComponent, MaplibreViewMarker } from './maplibre-view.component';

/**
 * Stand-ins for MapLibre's Map, Marker and Popup: they record what the component asks for and let
 * a test fire the SDK's events.
 */
class FakeMap {
  static last: FakeMap;
  removed = false;
  options: any;
  sources: Record<string, any> = {};
  fitBoundsCalls: any[] = [];
  touchZoomRotate = { disableRotation: () => {} };
  private listeners: Record<string, ((event?: any) => void)[]> = {};

  constructor(options: any) {
    this.options = options;
    FakeMap.last = this;
  }

  on(type: string, listener: (event?: any) => void) {
    (this.listeners[type] = this.listeners[type] || []).push(listener);
    return this;
  }

  fire(type: string, event: any = {}) {
    (this.listeners[type] || []).forEach(listener => listener(event));
  }

  addControl() {}
  addSource(id: string, source: any) {
    this.sources[id] = { ...source, setData: (data: any) => this.sources[id].data = data };
  }
  getSource(id: string) { return this.sources[id]; }
  addLayer() {}
  jumpTo() {}
  fitBounds(bounds: any) { this.fitBoundsCalls.push(bounds); }
  remove() { this.removed = true; }
}

class FakeMarker {
  static all: FakeMarker[] = [];
  element: HTMLElement;
  lngLat: [number, number];
  popup: any;
  removed = false;
  private listeners: Record<string, () => void> = {};

  constructor(public options: any) {
    this.element = options.element || document.createElement('div');
    this.element.classList.add('maplibregl-marker');
    FakeMarker.all.push(this);
  }

  getElement() { return this.element; }
  setLngLat(lngLat: [number, number]) { this.lngLat = lngLat; return this; }
  getLngLat() { return { lng: this.lngLat[0], lat: this.lngLat[1] }; }
  setPopup(popup: any) { this.popup = popup; return this; }
  addTo() { return this; }
  remove() { this.removed = true; }
  on(type: string, listener: () => void) { this.listeners[type] = listener; return this; }
  fire(type: string) { this.listeners[type]?.(); }
}

class FakePopup {
  text: string;
  setText(text: string) { this.text = text; return this; }
}

const FAKE_GL = { Map: FakeMap, Marker: FakeMarker, Popup: FakePopup, NavigationControl: class {} };

// A page using the view, so its inputs and change checks arrive the way they do in the app.
@Component({
  template: `<app-maplibre-view [markers]="markers" [path]="path" [draggable]="draggable"></app-maplibre-view>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
class HostComponent {
  markers: MaplibreViewMarker[] = [];
  path = [];
  draggable = false;
  @ViewChild(MaplibreViewComponent, { static: true }) view: MaplibreViewComponent;
}

describe('MaplibreViewComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let component: MaplibreViewComponent;

  beforeEach(async () => {
    FakeMarker.all = [];
    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [MaplibreViewComponent, HostComponent],
      // As in the app (see app.module.ts).
      providers: [provideZoneChangeDetection()]
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    component = host.view;
    spyOn(component, 'loadMaplibre').and.returnValue(Promise.resolve(FAKE_GL));
    spyOn(console, 'error');
  });

  function start(markers: MaplibreViewMarker[]) {
    host.markers = markers;
    fixture.detectChanges();
    tick();
    FakeMap.last.fire('load');
  }

  function liveMarkers(): FakeMarker[] {
    return FakeMarker.all.filter(marker => !marker.removed);
  }

  it('draws the markers with their info text and fits them', fakeAsync(() => {
    start([
      { position: { lat: 1, lng: 2 }, infoText: 'Warehouse' },
      { position: { lat: 3, lng: 4 }, label: { text: '7' } }
    ]);

    expect(liveMarkers().map(marker => marker.lngLat)).toEqual([[2, 1], [4, 3]]);
    expect(liveMarkers()[0].popup.text).toBe('Warehouse');
    expect(liveMarkers()[1].element.textContent).toContain('7');
    expect(FakeMap.last.fitBoundsCalls).toEqual([[[2, 1], [4, 3]]]);
  }));

  it('skips markers without a usable position', fakeAsync(() => {
    start([
      { position: { lat: NaN, lng: 2 } },
      { position: null },
      { position: { lat: 95, lng: 2 } },
      { position: { lat: 1, lng: 2 } }
    ]);

    expect(liveMarkers().length).toBe(1);
  }));

  it('redraws when the page changes its marker array in place', fakeAsync(() => {
    const markers = [{ position: { lat: 1, lng: 2 } }];
    start(markers);

    markers.push({ position: { lat: 5, lng: 6 } });
    fixture.detectChanges();

    expect(liveMarkers().map(marker => marker.lngLat)).toEqual([[2, 1], [6, 5]]);
    // Adding a pin does not move the map; only the first fit and explicit fit() calls do.
    expect(FakeMap.last.fitBoundsCalls.length).toBe(1);

    component.fit();
    fixture.detectChanges();
    expect(FakeMap.last.fitBoundsCalls.length).toBe(2);
  }));

  it('emits a double-click as a Google-Maps-shaped event', fakeAsync(() => {
    start([]);
    const emitted: any[] = [];
    component.mapDblclick.subscribe(event => emitted.push(event));

    FakeMap.last.fire('dblclick', { lngLat: { lat: 10, lng: 20 }, originalEvent: { target: document.body } });

    expect(emitted.length).toBe(1);
    expect(emitted[0].latLng.lat()).toBe(10);
    expect(emitted[0].latLng.lng()).toBe(20);
    expect(emitted[0].latLng.toJSON()).toEqual({ lat: 10, lng: 20 });
  }));

  it('fits data that arrives after the map loaded, but not the pin the user drops', fakeAsync(() => {
    start([]);
    expect(FakeMap.last.fitBoundsCalls.length).toBe(0);

    host.markers = [{ position: { lat: 1, lng: 2 } }];
    fixture.detectChanges();
    expect(FakeMap.last.fitBoundsCalls.length).toBe(1);
  }));

  it('does not move the map to the first pin the user drops', fakeAsync(() => {
    start([]);
    component.mapDblclick.subscribe(event => host.markers = [{ position: event.latLng.toJSON() }]);

    FakeMap.last.fire('dblclick', { lngLat: { lat: 10, lng: 20 }, originalEvent: { target: document.body } });
    fixture.detectChanges();

    expect(liveMarkers().length).toBe(1);
    expect(FakeMap.last.fitBoundsCalls.length).toBe(0);
  }));

  it('does not report a click on a pin as a click on the map', fakeAsync(() => {
    start([{ position: { lat: 1, lng: 2 } }]);
    const clicked = jasmine.createSpy('mapClick');
    component.mapClick.subscribe(clicked);

    FakeMap.last.fire('click', { lngLat: { lat: 1, lng: 2 }, originalEvent: { target: liveMarkers()[0].element } });

    expect(clicked).not.toHaveBeenCalled();
  }));

  it('reports right-clicks and drags with the marker index', fakeAsync(() => {
    host.draggable = true;
    start([{ position: { lat: 1, lng: 2 } }, { position: { lat: 3, lng: 4 } }]);
    const rightClicked: number[] = [];
    const dragged: any[] = [];
    component.markerRightclick.subscribe(index => rightClicked.push(index));
    component.markerDragend.subscribe(event => dragged.push(event));

    const second = liveMarkers()[1];
    expect(second.options.draggable).toBeTrue();
    second.element.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
    second.setLngLat([40, 30]);
    second.fire('dragend');

    expect(rightClicked).toEqual([1]);
    expect(dragged[0].index).toBe(1);
    expect(dragged[0].event.latLng.toJSON()).toEqual({ lat: 30, lng: 40 });
  }));

  it('draws the path as a line', fakeAsync(() => {
    host.path = [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }];
    start([]);

    expect(FakeMap.last.sources['ina_view_path'].data.geometry.coordinates).toEqual([[2, 1], [4, 3]]);
  }));

  it('releases the map when destroyed', fakeAsync(() => {
    start([]);
    const map = FakeMap.last;

    fixture.destroy();

    expect(map.removed).toBeTrue();
  }));

  it('shows a message when the style cannot be loaded', fakeAsync(() => {
    fixture.detectChanges();
    tick();
    const map = FakeMap.last;

    map.fire('error', { error: new Error('style failed') });
    fixture.detectChanges();

    expect(map.removed).toBeTrue();
    expect(component.mapUnavailable).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('The map is unavailable.');
  }));
});
