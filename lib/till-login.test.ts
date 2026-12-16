import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readTillLogin, tillLoginText } from './till-login';

const response = {
  message: 'User created successfully. A till PIN was emailed.',
  user_id: 'u1',
  till_login: { full_name: 'Bisi Ade', email: 'bisi@example.test', username: 'bisi', location: 'Alade', pin: '4821' },
};

describe('readTillLogin', () => {
  it('reads the till details from a create response', () => {
    assert.deepEqual(readTillLogin(response), {
      fullName: 'Bisi Ade', email: 'bisi@example.test', username: 'bisi', location: 'Alade', pin: '4821',
    });
  });
  it('is null when the new user has no till PIN', () => {
    assert.equal(readTillLogin({ message: 'User created successfully', user_id: 'u1' }), null);
    assert.equal(readTillLogin(undefined), null);
  });
  it('is null for a PIN that is not 4 digits, so nothing wrong is shown', () => {
    assert.equal(readTillLogin({ till_login: { ...response.till_login, pin: '12a4' } }), null);
  });
  it('keeps a missing username and location as null', () => {
    const t = readTillLogin({ till_login: { ...response.till_login, username: null, location: '' } });
    assert.equal(t?.username, null);
    assert.equal(t?.location, null);
  });
});

describe('tillLoginText', () => {
  it('puts every detail on its own line, the PIN last', () => {
    assert.equal(
      tillLoginText(readTillLogin(response)!),
      'Name: Bisi Ade\nEmail: bisi@example.test\nUsername: bisi\nLocation: Alade\nTill PIN: 4821',
    );
  });
  it('leaves out the username and location when there are none', () => {
    assert.equal(
      tillLoginText({ fullName: 'Bisi Ade', email: 'bisi@example.test', username: null, location: null, pin: '4821' }),
      'Name: Bisi Ade\nEmail: bisi@example.test\nTill PIN: 4821',
    );
  });
});
