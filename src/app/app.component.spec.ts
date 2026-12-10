import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed, waitForAsync } from '@angular/core/testing';
import { AppComponent } from './app.component';
import { environment } from '../environments/environment';
import { TESTING_IMPORTS, TESTING_PROVIDERS } from '../testing/shared-testing';

describe('AppComponent', () => {
  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      imports: TESTING_IMPORTS,
      providers: TESTING_PROVIDERS,
      declarations: [
        AppComponent
      ],
    }).compileComponents();
  }));

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.debugElement.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should have the app name as title', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.debugElement.componentInstance;
    expect(app.title).toEqual(environment.appName);
  });

  it('never loads Google Maps with the MapLibre provider', () => {
    const original = { mapProvider: environment.mapProvider, googleMapsApiKey: environment.googleMapsApiKey };
    Object.assign(environment, { mapProvider: 'maplibre', googleMapsApiKey: 'a-key' });
    const appendChild = spyOn(document.head, 'appendChild').and.callThrough();
    try {
      const fixture = TestBed.createComponent(AppComponent);
      fixture.componentInstance.loadGoogleMaps();
      const scripts = appendChild.calls.allArgs().map(args => (args[0] as HTMLScriptElement).src || '');
      expect(scripts.some(src => src.includes('maps.googleapis.com'))).toBeFalse();
    } finally {
      Object.assign(environment, original);
    }
  });

});
