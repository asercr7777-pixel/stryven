import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPasswordStrength,
  getSignupPasswordRequirements,
  isValidSignupPassword,
  SIGNUP_PASSWORD_MIN_LENGTH,
} from './passwordPolicy';

test('new account password policy requires at least 12 characters', () => {
  assert.equal(SIGNUP_PASSWORD_MIN_LENGTH, 12);
  assert.equal(isValidSignupPassword('Abc123!xyz'), false);
  assert.equal(isValidSignupPassword('Abcdef123!xyz'), true);
});

test('new account password policy requires lowercase, uppercase, number, and symbol', () => {
  assert.equal(isValidSignupPassword('ABCDEFGHIJK1!'), false);
  assert.equal(isValidSignupPassword('abcdefghijk1!'), false);
  assert.equal(isValidSignupPassword('Abcdefghijkl!'), false);
  assert.equal(isValidSignupPassword('Abcdefghijk1'), false);
  assert.equal(isValidSignupPassword('Abcdefghijk1 '), false);
});

test('password requirements expose each missing criterion', () => {
  assert.deepEqual(getSignupPasswordRequirements('ABCDEFGHIJK1'), {
    length: true,
    lowercase: false,
    uppercase: true,
    number: true,
    symbol: false,
  });
});

test('password strength score remains within the six-step meter', () => {
  assert.equal(getPasswordStrength('').score, 0);
  assert.equal(getPasswordStrength('Abcdef123!xyz').score, 6);
  assert.equal(getPasswordStrength('Abcdef123!xyz').label, 'Very strong');
});
