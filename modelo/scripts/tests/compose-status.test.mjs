import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failedFrom } from '../lib/compose-status.mjs';

// O wait-local.mjs para na hora quando um job ou serviço do ambiente local sai com erro, em vez de esperar o prazo.

test('só o contêiner que saiu com código diferente de 0 conta como parado com erro', () => {
  const text = [
    'p-local-migrate-1\tmigrate\tExited (139) 2 minutes ago',
    'p-local-telemetry-init-1\ttelemetry-init\tExited (0) 3 minutes ago',
    'p-local-api-1\tapi\tUp 2 minutes (healthy)',
    'p-local-bootstrap-1\tbootstrap\tExited (1) About a minute ago',
    'p-local-keycloak-1\tkeycloak\tRestarting (1) 5 seconds ago',
    '',
  ].join('\r\n');
  assert.deepEqual(failedFrom(text), [
    { name: 'p-local-migrate-1', service: 'migrate', status: 'Exited (139) 2 minutes ago' },
    { name: 'p-local-bootstrap-1', service: 'bootstrap', status: 'Exited (1) About a minute ago' },
  ]);
  assert.deepEqual(failedFrom(''), []);
});
