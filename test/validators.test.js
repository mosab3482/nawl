'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateUser, userSchema, loginSchema, passwordSchema, emailSchema, otpSchema,
} = require('../validators/userValidate');

const validUser = { username: 'mosab', email: 'Mosab@Example.com', password: 'Str0ng!pass' };

test('a valid registration passes and the email is lower-cased', () => {
  const parsed = userSchema.parse(validUser);
  assert.equal(parsed.email, 'mosab@example.com');
});

test('weak passwords are rejected', () => {
  for (const password of ['Sh0rt!', 'alllowercase1!', 'ALLUPPERCASE1!', 'NoNumbers!!', 'NoSpecial123']) {
    assert.equal(userSchema.safeParse({ ...validUser, password }).success, false, password);
  }
});

test('username length is enforced', () => {
  assert.equal(userSchema.safeParse({ ...validUser, username: 'ab' }).success, false);
  assert.equal(userSchema.safeParse({ ...validUser, username: 'x'.repeat(21) }).success, false);
});

test('invalid email is rejected', () => {
  assert.equal(emailSchema.safeParse({ email: 'not-an-email' }).success, false);
  assert.equal(loginSchema.safeParse({ email: 'a@b', password: 'x'.repeat(8) }).success, false);
});

test('OTP must be exactly six digits', () => {
  assert.equal(otpSchema.safeParse({ otp: '123456' }).success, true);
  for (const otp of ['12345', '1234567', '12a456', '']) {
    assert.equal(otpSchema.safeParse({ otp }).success, false, otp);
  }
});

test('new password follows the same strength rules', () => {
  assert.equal(passwordSchema.safeParse({ newPassword: 'Str0ng!pass', confirmPassword: 'Str0ng!pass' }).success, true);
  assert.equal(passwordSchema.safeParse({ newPassword: 'weak', confirmPassword: 'weak' }).success, false);
});

test('validateUser middleware calls next() on valid input', async () => {
  let called = false;
  await validateUser(userSchema)({ body: validUser }, {}, () => { called = true; });
  assert.equal(called, true);
});

test('validateUser middleware answers 400 on invalid input', async () => {
  let status; let payload;
  const res = { status(code) { status = code; return this; }, json(body) { payload = body; return this; } };
  await validateUser(userSchema)({ body: { ...validUser, password: 'weak' } }, res, () => assert.fail('next must not run'));
  assert.equal(status, 400);
  assert.equal(payload.success, false);
});
