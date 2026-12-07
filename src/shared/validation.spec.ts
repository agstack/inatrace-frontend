import { UntypedFormArray, UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import {
  DateNotInFuture,
  DateNotInPast,
  DateOfBirthForMinimalAge,
  DatesInOrder,
  EmailValidator,
  MinLengthArrayValidator,
  MinLengthArrayValidatorForField,
  MinLengthArrayValidatorForFieldIfField2IsChecked,
  MinLengthHTMLStripped,
  MaxLengthArrayValidator,
  ListNotEmptyValidator,
  URLValidator,
  UndesrcoreAndCapitalsValidator,
  YearNotInFuture,
  isNonNegative,
  isEmptyObject,
  javaLongOverflow,
  maxActiveArrayControls,
  multiFieldValidator,
  mustBeChecked,
  notIsNaNValidator,
  performMultiFieldValidation,
  percentValidator,
  requiredFieldIfOtherFieldHasValue,
  validateEmail
} from './validation';

describe('shared validation', () => {
  function control(value: any): UntypedFormControl {
    return new UntypedFormControl(value);
  }

  describe('numeric validators', () => {
    it('rejects NaN values', () => {
      expect(notIsNaNValidator(control(2))).toBeNull();
      expect(notIsNaNValidator(control(NaN))).toEqual({ NaN: true });
      expect(notIsNaNValidator(control(null))).toBeNull();
      expect(notIsNaNValidator(control('abc'))).toEqual({ NaN: true });
    });

    it('rejects negative and NaN values', () => {
      expect(isNonNegative(control(0))).toBeNull();
      expect(isNonNegative(control(10))).toBeNull();
      expect(isNonNegative(control(-1))).toEqual({ negative: true });
      expect(isNonNegative(control(NaN))).toEqual({ negative: true });
    });

    it('validates percentages and their boundaries', () => {
      expect(percentValidator(control(null))).toBeUndefined();
      expect(percentValidator(control(0))).toBeUndefined();
      expect(percentValidator(control(100))).toBeNull();
      expect(percentValidator(control(101))).toEqual({ wrongPercent: true });
      expect(percentValidator(control(-1))).toEqual({ wrongPercent: true });
      expect(percentValidator(control(NaN))).toBeUndefined();
    });

    it('rejects values outside the Java int range', () => {
      expect(javaLongOverflow(control(-2147483648))).toBeNull();
      expect(javaLongOverflow(control(2147483647))).toBeNull();
      expect(javaLongOverflow(control(-2147483649))).toEqual({ longIntOverflow: true });
      expect(javaLongOverflow(control(2147483648))).toEqual({ longIntOverflow: true });
    });
  });

  describe('text and format validators', () => {
    it('validates e-mail addresses', () => {
      expect(validateEmail('person@example.com')).toBeTrue();
      expect(validateEmail('bad')).toBeFalse();
      expect(validateEmail('')).toBeTrue();

      expect(EmailValidator()(control('person@example.com'))).toBeNull();
      expect(EmailValidator()(control('bad'))).toEqual({ wrongEmail: true });
    });

    it('validates URLs with and without a required scheme', () => {
      expect(URLValidator()(control('https://example.com'))).toBeNull();
      expect(URLValidator()(control('example.com'))).toEqual({ urlNiValid: true });
      expect(URLValidator(false)(control('example.com'))).toBeNull();
      expect(URLValidator()(control('not a url'))).toEqual({ urlNiValid: true });
    });

    it('validates upper-case underscore codebook keys', () => {
      expect(UndesrcoreAndCapitalsValidator()(control('ABC_1'))).toBeNull();
      expect(UndesrcoreAndCapitalsValidator()(control('abc'))).toEqual({ wrongInput: true });
      expect(UndesrcoreAndCapitalsValidator()(control(''))).toBeNull();
    });

    it('validates HTML-stripped minimum length', () => {
      expect(MinLengthHTMLStripped(4)(control('<b>abcd</b>'))).toBeNull();
      expect(MinLengthHTMLStripped(4)(control('ab'))).toEqual({ minlength: { requiredLength: 4 } });
      expect(MinLengthHTMLStripped(4)(control(null))).toBeNull();
    });

    it('recognises empty objects without treating null as empty', () => {
      expect(isEmptyObject({})).toBeTrue();
      expect(isEmptyObject({ a: 1 })).toBeFalse();
      expect(isEmptyObject(null)).toBeFalse();
    });
  });

  describe('array validators', () => {
    it('validates minimum array length', () => {
      expect(MinLengthArrayValidator(2)(control(['a']))).toEqual({ minLengthArray: { length: 2 } });
      expect(MinLengthArrayValidator(2)(control(['a', 'b']))).toBeNull();
    });

    it('validates a field array and handles a missing field', () => {
      const group = new UntypedFormGroup({
        items: new UntypedFormControl(['a'])
      });
      expect(MinLengthArrayValidatorForField('items', 2)(group)).toBeNull();
      expect(group.get('items').hasError('minLengthArray')).toBeTrue();

      const valid = new UntypedFormGroup({ items: new UntypedFormControl(['a', 'b']) });
      expect(MinLengthArrayValidatorForField('items', 2)(valid)).toBeNull();
      expect(MinLengthArrayValidatorForField('missing', 2)(valid)).toBeNull();
    });

    it('validates a field only when the other field is checked', () => {
      const group = new UntypedFormGroup({
        items: new UntypedFormControl(['a']),
        active: new UntypedFormControl(false)
      });
      expect(MinLengthArrayValidatorForFieldIfField2IsChecked('items', 'active', 2)(group)).toBeNull();

      group.get('active').setValue(true);
      expect(MinLengthArrayValidatorForFieldIfField2IsChecked('items', 'active', 2)(group)).toBeNull();
      expect(group.get('items').hasError('minLengthArray')).toBeTrue();

      group.get('items').setValue(['a', 'b']);
      expect(MinLengthArrayValidatorForFieldIfField2IsChecked('items', 'active', 2)(group)).toBeNull();
    });

    it('rejects arrays longer than the maximum', () => {
      expect(MaxLengthArrayValidator(3)(control(['a']))).toBeNull();
      expect(MaxLengthArrayValidator(3)(control(['a', 'b', 'c', 'd']))).toEqual({
        maxLengthArray: { lenght: 3 }
      });
    });

    it('limits the number of active array controls', () => {
      const formArray = new UntypedFormArray([
        new UntypedFormGroup({ active: new UntypedFormControl(true) }),
        new UntypedFormGroup({ active: new UntypedFormControl(false) })
      ]);

      expect(maxActiveArrayControls(1)(formArray)).toBeNull();
      formArray.push(new UntypedFormGroup({ active: new UntypedFormControl(true) }));
      expect(maxActiveArrayControls(1)(formArray)).toEqual({ maxActive: { expected: 1, actual: 2 } });
    });

    it('validates that a list is not empty', () => {
      expect(ListNotEmptyValidator()(control(null))).toEqual({ required: true });
      expect(ListNotEmptyValidator()(control([]))).toEqual({ required: true });
      expect(ListNotEmptyValidator()(control(['a']))).toBeNull();
    });
  });

  describe('date validators', () => {
    const today = new Date(2026, 11, 7, 12, 0, 0);

    beforeEach(() => {
      jasmine.clock().install();
      jasmine.clock().mockDate(today);
    });

    afterEach(() => {
      jasmine.clock().uninstall();
    });

    it('validates the minimum-age boundary', () => {
      expect(DateOfBirthForMinimalAge(18)(control('2008-12-07T12:00:00'))).toBeNull();
      expect(DateOfBirthForMinimalAge(18)(control('2008-12-06T12:00:00'))).toBeNull();
      expect(DateOfBirthForMinimalAge(18)(control('2008-12-08T12:00:00'))).toEqual({
        tooYoung: { age: 17, minAge: 18 }
      });
      expect(DateOfBirthForMinimalAge(18)(control('2016-12-07T12:00:00'))).toEqual({
        tooYoung: { age: 10, minAge: 18 }
      });
      expect(DateOfBirthForMinimalAge(18)(control(null))).toBeNull();
    });

    it('rejects future years and dates', () => {
      expect(YearNotInFuture()(control(2026))).toBeNull();
      expect(YearNotInFuture()(control(2027))).toEqual({ yearInFuture: true });
      expect(YearNotInFuture()(control(null))).toBeNull();

      expect(DateNotInFuture()(control('2026-12-06'))).toBeNull();
      expect(DateNotInFuture()(control('2026-12-08'))).toEqual({ dateInFuture: true });
      expect(DateNotInFuture()(control(null))).toBeNull();
    });

    it('rejects past dates', () => {
      expect(DateNotInPast()(control('2026-12-06'))).toEqual({ dateInPast: true });
      expect(DateNotInPast()(control('2026-12-08'))).toBeNull();
      expect(DateNotInPast()(control(null))).toBeNull();
    });

    it('requires the start date to be before the end date', () => {
      const group = new UntypedFormGroup({
        start: new UntypedFormControl('2024-01-01'),
        end: new UntypedFormControl('2024-02-01')
      });
      expect(DatesInOrder('start', 'end')(group)).toBeNull();

      group.get('end').setValue('2023-12-01');
      expect(DatesInOrder('start', 'end')(group)).toBeNull();
      expect(group.get('start').hasError('startLaterThanEnd')).toBeTrue();
      expect(group.get('end').hasError('startLaterThanEnd')).toBeTrue();

      group.get('start').setValue(null);
      group.get('start').setErrors(null);
      group.get('end').setErrors(null);
      expect(DatesInOrder('start', 'end')(group)).toBeNull();
      expect(group.get('start').errors).toBeNull();
    });
  });

  describe('multi-field and conditional validators', () => {
    it('merges and removes multi-field errors on the affected controls', () => {
      const group = new UntypedFormGroup({
        first: new UntypedFormControl(''),
        second: new UntypedFormControl('')
      });
      let error: any = { atLeastOne: true };

      performMultiFieldValidation(group, ['first', 'second'], () => error, ['atLeastOne']);
      expect(group.get('first').hasError('atLeastOne')).toBeTrue();
      expect(group.get('second').hasError('atLeastOne')).toBeTrue();

      error = null;
      performMultiFieldValidation(group, ['first', 'second'], () => error, ['atLeastOne']);
      expect(group.get('first').errors).toBeNull();
      expect(group.get('second').errors).toBeNull();

      expect(performMultiFieldValidation(null, ['first'], () => error, ['atLeastOne'])).toBeNull();
    });

    it('applies a multi-field validator to a group', () => {
      const group = new UntypedFormGroup({
        first: new UntypedFormControl(''),
        second: new UntypedFormControl('')
      });
      const validator = multiFieldValidator(
        ['first', 'second'],
        () => ({ atLeastOne: true }),
        ['atLeastOne']
      );

      expect(validator(group)).toBeNull();
      expect(group.get('first').hasError('atLeastOne')).toBeTrue();
    });

    it('requires a field only when another field has a specific value', () => {
      expect(requiredFieldIfOtherFieldHasValue(null, 'field', 'other', 'X')).toBeNull();

      const group = new UntypedFormGroup({
        field: new UntypedFormControl(null),
        other: new UntypedFormControl('Y')
      });
      expect(requiredFieldIfOtherFieldHasValue(group, 'field', 'other', 'X')).toBeNull();

      group.get('other').setValue('X');
      expect(requiredFieldIfOtherFieldHasValue(group, 'field', 'other', 'X')).toEqual({ required: true });

      group.get('field').setValue('value');
      expect(requiredFieldIfOtherFieldHasValue(group, 'field', 'other', 'X')).toBeNull();
    });

    it('requires a checkbox to be checked', () => {
      expect(mustBeChecked(control(true))).toBeNull();
      expect(mustBeChecked(control(false))).toEqual({ notChecked: true });
    });
  });
});
