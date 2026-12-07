import { UntypedFormArray, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { of } from 'rxjs';
import {
  applyValidationScheme,
  bottomInScreen,
  camelize,
  correctRound2,
  correctRound4,
  correctRound6,
  dateISOString,
  dbKey,
  defaultEmptyObject,
  defaultIfNull,
  deleteNullFields,
  duplicateValidationScheme,
  fancyNavigate,
  formAssign,
  formatBytes,
  formatDateWithDots,
  formatDateWithDotsAtHour,
  formatDateTimeWithDots,
  generateFormFromMetadata,
  getParentKey,
  getPath,
  getValidatorParameter,
  idEquals,
  isEmptyDictionary,
  isElementInViewport,
  isRequired,
  objectMap,
  objectSlice,
  pripraviSifrant,
  removeValidators,
  setForceExpand,
  setForceFormControl,
  setNavigationParameter,
  setSelectedIdFieldFromQueryParams,
  topInScreen,
  uuidv4
} from './utils';

describe('shared utils', () => {
  function primitive(name: string, overrides: any = {}) {
    return {
      name,
      classname: 'Test',
      isPrimitiveType: true,
      isListContainer: false,
      isEnum: false,
      required: false,
      ...overrides
    };
  }

  function complex(name: string, vars: any[], overrides: any = {}) {
    return {
      name,
      classname: 'Test',
      isPrimitiveType: false,
      isListContainer: false,
      isEnum: false,
      required: false,
      metadata: () => ({ classname: 'Test', vars }),
      ...overrides
    };
  }

  describe('object helpers', () => {
    it('maps object keys and values', () => {
      expect(objectMap({ a: 1, b: 2 }, (key, value) => `${key}:${value}`))
        .toEqual({ a: 'a:1', b: 'b:2' });
    });

    it('returns the default only for null and undefined', () => {
      expect(defaultIfNull(null, 'fallback')).toBe('fallback');
      expect(defaultIfNull(undefined, 'fallback')).toBe('fallback');
      expect(defaultIfNull(0, 10)).toBe(0);
      expect(defaultIfNull(false, true)).toBeFalse();
      expect(defaultIfNull('', 'fallback')).toBe('');
    });

    it('slices only keys present on the object', () => {
      expect(objectSlice({ a: 1, b: 2 }, ['a', 'missing' as any])).toEqual({ a: 1 });
      expect(objectSlice({ a: 1 }, [])).toEqual({});
    });

    it('builds a codebook from an object and applies lowercase', () => {
      expect(pripraviSifrant({ A: 'Alpha', B: 'Beta' })).toEqual([
        { id: 'A', value: 'Alpha' },
        { id: 'B', value: 'Beta' }
      ]);
      expect(pripraviSifrant({ A: 'Alpha' }, true)).toEqual([
        { id: 'a', value: 'alpha' }
      ]);
      expect(pripraviSifrant([])).toEqual([]);
      expect(pripraviSifrant('not-an-object')).toEqual([]);
    });

    it('removes null and undefined fields without removing falsy values', () => {
      const value: any = { a: null, b: undefined, c: 0, d: false, e: '' };
      deleteNullFields(value);
      expect(value).toEqual({ c: 0, d: false, e: '' });
    });

    it('recognises empty dictionaries', () => {
      expect(isEmptyDictionary({})).toBeTrue();
      expect(isEmptyDictionary({ a: 1 })).toBeFalse();
      expect(isEmptyDictionary(null)).toBeTrue();
      expect(isEmptyDictionary([])).toBeFalse();
    });

    it('compares ids and reads database keys', () => {
      expect(idEquals(1, 1)).toBeTrue();
      expect(idEquals({ id: 1 }, { id: 1 })).toBeTrue();
      expect(idEquals({ id: 1 }, { id: 2 })).toBeFalse();
      expect(idEquals(null, null)).toBeTrue();
      expect(dbKey({ dbKey: 'a' })).toBe('a');
      expect(dbKey({ _id: 'b' })).toBe('b');
      expect(dbKey({})).toBeNull();
    });

    it('generates UUID v4 values', () => {
      const first = uuidv4();
      const second = uuidv4();
      expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(second).not.toBe(first);
    });

    it('camelizes words and preserves empty input', () => {
      expect(camelize('hello world')).toBe('helloWorld');
      expect(camelize('Hello world')).toBe('helloWorld');
      expect(camelize('')).toBe('');
    });
  });

  describe('form helpers', () => {
    it('finds the parent control key and returns null for a root', () => {
      const child = new UntypedFormControl('');
      const group = new UntypedFormGroup({ child });
      expect(getParentKey(child)).toBe('child');
      expect(getParentKey(group)).toBeNull();
    });

    it('detects required validators', () => {
      const required = new UntypedFormControl('', Validators.required);
      const optional = new UntypedFormControl('', Validators.minLength(2));
      expect(isRequired(required)).toBeTrue();
      expect(isRequired(optional)).toBeFalsy();
    });

    it('removes validators and updates validity', () => {
      const control = new UntypedFormControl('', Validators.required);
      const group = new UntypedFormGroup({ control });
      expect(control.hasError('required')).toBeTrue();

      removeValidators(group, ['control']);

      expect(control.validator).toBeNull();
      expect(control.valid).toBeTrue();
    });

    it('applies a validation scheme to a group and child controls', () => {
      const group = new UntypedFormGroup({
        name: new UntypedFormControl('')
      });
      applyValidationScheme(group, {
        validators: [Validators.required],
        fields: {
          name: { validators: [Validators.required] }
        }
      } as any);

      expect(group.validator).not.toBeNull();
      expect(group.get('name').validator).not.toBeNull();
      expect(group.get('name').hasError('required')).toBeTrue();
    });

    it('rejects a validation scheme with a non-matching field', () => {
      const group = new UntypedFormGroup({ name: new UntypedFormControl('') });

      expect(() => applyValidationScheme(group, {
        fields: { missing: { validators: [] } }
      } as any)).toThrowError(/Non matching key/);
    });

    it('duplicates validation schemes deeply', () => {
      const original = {
        validators: [Validators.required],
        fields: { child: { validators: [Validators.minLength(2)] } }
      } as any;

      const copy = duplicateValidationScheme(original);
      expect(copy).not.toBe(original);
      expect(copy.validators).not.toBe(original.validators);
      expect(copy.fields.child).not.toBe(original.fields.child);

      original.validators.push(Validators.maxLength(5));
      original.fields.child.validators.push(Validators.maxLength(5));

      expect(copy.validators.length).toBe(1);
      expect(copy.fields.child.validators.length).toBe(1);
    });

    it('sets force flags without mutating the original scheme', () => {
      const original = { validators: [], fields: {} } as any;
      const forceControl = setForceFormControl(original, true);
      const forceExpand = setForceExpand(original, true);

      expect(forceControl.forceFormControl).toBeTrue();
      expect(forceExpand.forceExpand).toBeTrue();
      expect(original.forceFormControl).toBeUndefined();
      expect(original.forceExpand).toBeUndefined();
    });

    it('generates primitive controls and validates the required field', () => {
      const form = generateFormFromMetadata(
        { classname: 'Test', vars: [primitive('name')] },
        { name: 'Acme' },
        { fields: { name: { validators: [Validators.required] } } } as any
      );

      expect(form.get('name').value).toBe('Acme');
      expect(form.get('name').validator).not.toBeNull();
    });

    it('generates primitive and complex form arrays with their values', () => {
      const primitiveList = generateFormFromMetadata(
        { classname: 'Test', vars: [primitive('items', { isListContainer: true })] },
        { items: [1, 2] }
      );
      const primitiveArray = primitiveList.get('items') as UntypedFormArray;
      expect(primitiveArray).toBeInstanceOf(UntypedFormArray);
      expect(primitiveArray.length).toBe(2);
      expect(primitiveArray.at(0).value).toBe(1);
      expect(primitiveArray.at(1).value).toBe(2);

      const complexList = generateFormFromMetadata(
        { classname: 'Test', vars: [complex('children', [primitive('name')], { isListContainer: true })] },
        { children: [{ name: 'A' }, { name: 'B' }] },
        {
          fields: {
            children: {
              arrayElementValidators: {
                forceExpand: true,
                fields: { name: { validators: [Validators.required] } }
              }
            }
          }
        } as any
      );
      const complexArray = complexList.get('children') as UntypedFormArray;
      expect(complexArray).toBeInstanceOf(UntypedFormArray);
      expect(complexArray.length).toBe(2);
      expect(complexArray.at(0)).toBeInstanceOf(UntypedFormGroup);
      expect((complexArray.at(0) as UntypedFormGroup).get('name').value).toBe('A');
      expect((complexArray.at(1) as UntypedFormGroup).get('name').value).toBe('B');
      expect((complexArray.at(0) as UntypedFormGroup).get('name').validator).not.toBeNull();
    });

    it('expands a complex value into a group', () => {
      const form = generateFormFromMetadata(
        { classname: 'Test', vars: [complex('child', [primitive('name')])] },
        { child: { name: 'Acme' } },
        { fields: { child: { forceExpand: true } } } as any
      );

      expect(form.get('child')).toBeInstanceOf(UntypedFormGroup);
      expect((form.get('child') as UntypedFormGroup).get('name').value).toBe('Acme');
    });

    it('rejects missing required complex values and conflicting force flags', () => {
      expect(() => generateFormFromMetadata(
        { classname: 'Test', vars: [complex('child', [], { required: true })] },
        {}
      )).toThrowError(/Required complex variable missing/);

      expect(() => generateFormFromMetadata(
        { classname: 'Test', vars: [complex('child', [primitive('name')])] },
        {},
        { fields: { child: { forceFormControl: true, forceExpand: true } } } as any
      )).toThrowError(/forceFormControl in forceExpand/);
    });

    it('creates an empty object from metadata', () => {
      expect(defaultEmptyObject({
        vars: [
          primitive('name'),
          complex('items', [primitive('value')], { isListContainer: true }),
          complex('child', [])
        ]
      })).toEqual({ name: null, items: [], child: null });
    });

    it('assigns primitive values into an existing form', () => {
      const form = new UntypedFormGroup({ name: new UntypedFormControl('') });
      formAssign(form, { classname: 'Test', vars: [primitive('name')] }, { name: 'Acme' }, { fields: { name: { validators: [] } } } as any);
      expect(form.get('name').value).toBe('Acme');
    });

    it('returns validator parameters or the default', () => {
      expect(getValidatorParameter([['max', 5]], 'max', 10)).toBe(5);
      expect(getValidatorParameter([['min', 1]], 'max', 10)).toBe(10);
      expect(getValidatorParameter(null, 'max', 10)).toBe(10);
    });
  });

  describe('number, byte and date helpers', () => {
    it('rounds values to the configured precision', () => {
      expect(correctRound2(1.005)).toBe(1.01);
      expect(correctRound4(1.00004)).toBe(1);
      expect(correctRound6(1.0000004)).toBe(1);
    });

    it('formats byte sizes', () => {
      expect(formatBytes(0)).toBe('0 B');
      expect(formatBytes(1024)).toBe('1 KB');
      expect(formatBytes(1536)).toBe('1.5 KB');
      expect(formatBytes(1024, 0)).toBe('1 KB');
    });

    it('formats ISO dates and invalid input', () => {
      expect(dateISOString(new Date(2024, 1, 3))).toBe('2024-02-03');
      expect(dateISOString('2024-02-03')).toBe('2024-02-03');
      expect(dateISOString(123 as any)).toBeNull();
      expect(formatDateWithDots('2024-02-03')).toBe('3.2.2024');
      expect(formatDateTimeWithDots('2024-02-03T10:20:00')).toBe('3.2.2024');
      expect(formatDateWithDotsAtHour('2024-02-03T10:20:00')).toContain('3.2.2024');
      expect(formatDateWithDotsAtHour('2024-02-03T10:20:00')).toContain('10:20');
    });
  });

  describe('navigation and DOM helpers', () => {
    it('navigates to external, anchor and internal links', () => {
      const router = jasmine.createSpyObj('Router', ['navigate']);
      const route = { snapshot: { url: [] } } as any;
      spyOn(window, 'open');
      const scrollTo = spyOn(window, 'scrollTo') as jasmine.Spy;
      const scrollIntoView = jasmine.createSpy('scrollIntoView');
      spyOn(document, 'getElementsByName').and.returnValue([{ scrollIntoView }] as any);

      fancyNavigate(route, router, 'https://example.com');
      expect(window.open).toHaveBeenCalledWith('https://example.com', '_blank');

      fancyNavigate(route, router, '#100');
      expect(scrollTo).toHaveBeenCalledWith({ top: 100, left: 0, behavior: 'smooth' } as any);

      fancyNavigate(route, router, '#section');
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

      fancyNavigate(route, router, '/farmers');
      expect(router.navigate).toHaveBeenCalledWith(['/farmers']);

      fancyNavigate(route, router, '/#section');
      expect(scrollIntoView).toHaveBeenCalled();

      fancyNavigate({ snapshot: { url: [{}] } } as any, router, '/#section');
      expect(router.navigate).toHaveBeenCalledWith(['/'], { fragment: 'section' });
    });

    it('checks element visibility against the viewport', () => {
      const element = {
        getBoundingClientRect: () => ({ top: 10, bottom: 100, left: 10, right: 100 })
      } as any;
      spyOnProperty(window, 'innerHeight', 'get').and.returnValue(200);
      spyOnProperty(window, 'innerWidth', 'get').and.returnValue(200);

      expect(topInScreen(element)).toBeTrue();
      expect(bottomInScreen(element)).toBeTrue();
      expect(isElementInViewport(element)).toBeTrue();

      element.getBoundingClientRect = () => ({ top: -1, bottom: 100, left: 10, right: 100 });
      expect(topInScreen(element)).toBeFalse();
      expect(isElementInViewport(element)).toBeFalse();
    });

    it('builds a route path from snapshots', () => {
      const route = {
        pathFromRoot: [
          { url: [{ path: 'company' }] },
          { url: [] },
          { url: [{ path: 'farmers' }, { path: '1' }] }
        ]
      } as any;
      expect(getPath(route)).toBe('company//farmers/1');
    });

    it('adds and removes navigation query parameters', () => {
      const router = jasmine.createSpyObj('Router', ['navigate']);
      const route = { snapshot: { queryParams: { a: '1', b: '2' } } } as any;

      setNavigationParameter(router, route, 'b', '3');
      expect(router.navigate).toHaveBeenCalledWith([], {
        relativeTo: route,
        queryParams: { a: '1', b: '3' }
      });

      setNavigationParameter(router, route, 'b', null);
      expect(router.navigate).toHaveBeenCalledWith([], {
        relativeTo: route,
        queryParams: { a: '1' }
      });
    });

    it('selects an id field from query params', async () => {
      const form = new UntypedFormControl(null);
      const selected = jasmine.createSpy('selected');
      const codebook = {
        getAllCandidates: () => of([{ dbKey: '1' }, { dbKey: '2' }])
      } as any;
      const component: any = {};
      const route = { snapshot: { queryParams: { id: '2' } } } as any;

      await setSelectedIdFieldFromQueryParams(component, route, 'id', form, codebook, selected);

      expect(component.id).toBe('2');
      expect(form.value).toEqual({ dbKey: '2' });
      expect(selected).toHaveBeenCalledWith({ dbKey: '2' });
    });
  });
});
