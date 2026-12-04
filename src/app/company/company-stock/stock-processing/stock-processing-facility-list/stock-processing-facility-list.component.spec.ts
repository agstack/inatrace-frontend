import { of, throwError } from 'rxjs';
import { StockProcessingFacilityListComponent } from './stock-processing-facility-list.component';

describe('StockProcessingFacilityListComponent', () => {
  let component: StockProcessingFacilityListComponent;
  let facilityService: any;
  let globalEventsManager: any;
  let authService: any;
  let nextId = 0;

  beforeEach(() => {
    nextId = 0;
    facilityService = {
      reorderFacilities: jasmine.createSpy('reorderFacilities').and.returnValue(of({ status: 'OK', data: [] }))
    };
    globalEventsManager = {
      showLoading: jasmine.createSpy('showLoading'),
      push: jasmine.createSpy('push')
    };
    authService = {
      userProfile$: of({ role: 'SYSTEM_ADMIN', companyIdsAdmin: [1] })
    };
    component = new StockProcessingFacilityListComponent(
      globalEventsManager,
      facilityService,
      {} as any,
      authService
    );
    component.companyId = 1;
    component.ngOnInit();
  });

  function facility(code: string | null, name: string, displayOrder?: number): any {
    return {
      id: ++nextId,
      name,
      displayOrder,
      facilityType: code ? { code, label: code } : null
    };
  }

  function names(): string[] {
    return component.displayedFacilities.map(item => item.name);
  }

  it('keeps the previous category and name order when no order is configured', () => {
    component.arrangeFacilities([
      facility('STORAGE', 'Storage B'),
      facility('WASHING_STATION', 'Washing A'),
      facility('COCOA_COLLECTION_TEST', 'Cocoa'),
      facility('STORAGE', 'Storage A')
    ]);

    expect(names()).toEqual(['Washing A', 'Storage A', 'Storage B', 'Cocoa']);
  });

  it('puts custom and untyped facilities after the known categories', () => {
    component.arrangeFacilities([
      facility('COCOA_PROCESSING_TEST', 'Cocoa'),
      facility(null, 'No type'),
      facility('ROASTED_COFFEE_STORAGE', 'Roasted')
    ]);

    expect(names()).toEqual(['Roasted', 'Cocoa', 'No type']);
  });

  it('uses displayOrder before the category fallback', () => {
    component.arrangeFacilities([
      facility('STORAGE', 'Storage', 1),
      facility('WASHING_STATION', 'Washing', 0)
    ]);

    expect(names()).toEqual(['Washing', 'Storage']);
  });

  it('appends facilities without displayOrder after the configured ones', () => {
    component.arrangeFacilities([
      facility('STORAGE', 'Storage without order'),
      facility('WASHING_STATION', 'Washing ordered', 0),
      facility('COCOA_PROCESSING_TEST', 'Cocoa without order')
    ]);

    expect(names()).toEqual(['Washing ordered', 'Storage without order', 'Cocoa without order']);
  });

  it('appends a new facility at the end when the others already have an order', () => {
    component.arrangeFacilities([
      facility('WASHING_STATION', 'First', 0),
      facility('STORAGE', 'Second', 1),
      facility('STORAGE', 'New facility')
    ]);

    expect(names()).toEqual(['First', 'Second', 'New facility']);
  });

  it('starts and cancels the reorder mode without changing the order', () => {
    component.arrangeFacilities([
      facility('WASHING_STATION', 'First'),
      facility('STORAGE', 'Second')
    ]);

    component.startReorder();

    expect(component.reordering).toBeTrue();
    expect(component.draftOrder.map(item => item.name)).toEqual(['First', 'Second']);

    component.cancelReorder();

    expect(component.reordering).toBeFalse();
    expect(component.draftOrder).toEqual([]);
    expect(names()).toEqual(['First', 'Second']);
  });

  it('moves facilities up and down without crossing the list boundaries', () => {
    component.arrangeFacilities([
      facility('WASHING_STATION', 'First'),
      facility('STORAGE', 'Second'),
      facility('ROASTED_COFFEE_STORAGE', 'Third')
    ]);
    component.startReorder();

    component.moveFacility(0, -1);
    expect(component.draftOrder.map(item => item.name)).toEqual(['First', 'Second', 'Third']);

    component.moveFacility(0, 1);
    expect(component.draftOrder.map(item => item.name)).toEqual(['Second', 'First', 'Third']);

    component.moveFacility(2, 1);
    expect(component.draftOrder.map(item => item.name)).toEqual(['Second', 'First', 'Third']);
  });

  it('saves the draft order and replaces the displayed list with the backend response', async () => {
    const first = facility('WASHING_STATION', 'First');
    const second = facility('STORAGE', 'Second');
    component.arrangeFacilities([first, second]);
    component.startReorder();
    component.moveFacility(0, 1);

    facilityService.reorderFacilities.and.returnValue(of({
      status: 'OK',
      data: [
        { ...second, displayOrder: 0 },
        { ...first, displayOrder: 1 }
      ]
    }));

    await component.saveOrder();

    expect(facilityService.reorderFacilities).toHaveBeenCalledWith(1, {
      facilityIds: [second.id, first.id]
    });
    expect(component.reordering).toBeFalse();
    expect(component.draftOrder).toEqual([]);
    expect(names()).toEqual(['Second', 'First']);
    expect(globalEventsManager.push).toHaveBeenCalledWith(jasmine.objectContaining({
      notificationType: 'success'
    }));
  });

  it('keeps the reorder mode and shows an error when saving fails', async () => {
    component.arrangeFacilities([
      facility('WASHING_STATION', 'First'),
      facility('STORAGE', 'Second')
    ]);
    component.startReorder();
    facilityService.reorderFacilities.and.returnValue(throwError(() => new Error('failure')));
    spyOn(console, 'error').and.callFake(() => {});

    await component.saveOrder();

    expect(component.reordering).toBeTrue();
    expect(component.draftOrder.map(item => item.name)).toEqual(['First', 'Second']);
    expect(globalEventsManager.push).toHaveBeenCalledWith(jasmine.objectContaining({
      notificationType: 'error'
    }));
  });

  it('hides the reorder action from users who are not company or system admins', () => {
    const nonAdminAuthService = {
      userProfile$: of({ role: 'USER', companyIdsAdmin: [] })
    };
    const nonAdminComponent = new StockProcessingFacilityListComponent(
      globalEventsManager,
      facilityService,
      {} as any,
      nonAdminAuthService as any
    );
    nonAdminComponent.companyId = 1;
    nonAdminComponent.ngOnInit();

    expect(nonAdminComponent.canReorder).toBeFalse();
  });
});
