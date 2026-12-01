import {describe,it,expect} from 'vitest';
import {octopusEndpoint,publisherEndpoint,composioCallback} from './endpoints';
describe('production endpoint configuration',()=>{
 it('uses the deployed Workers and preserves explicit local overrides',()=>{
  expect(octopusEndpoint({})).toBe('https://octopus-engine-app.benoitlubert.workers.dev');
  expect(publisherEndpoint({})).toBe('https://blacklace-publisher-worker.benoitlubert.workers.dev');
  expect(octopusEndpoint({OCTOPUS_URL:'http://127.0.0.1:3000/'})).toBe('http://127.0.0.1:3000');
  expect(publisherEndpoint({PUBLISHER_URL:'http://127.0.0.1:3001/',PUBLISHER_WORKER_URL:'https://existing.example'})).toBe('http://127.0.0.1:3001');
 });
 it('never invents a Composio callback and validates the explicit setting',()=>{
  expect(()=>composioCallback({})).toThrow('COMPOSIO_CALLBACK_URL_REQUIRED');
  expect(()=>composioCallback({COMPOSIO_CALLBACK_URL:'http://untrusted.example'})).toThrow('COMPOSIO_CALLBACK_URL_INVALID');
  expect(()=>composioCallback({COMPOSIO_CALLBACK_URL:'not-an-url'})).toThrow('COMPOSIO_CALLBACK_URL_INVALID');
  expect(composioCallback({COMPOSIO_CALLBACK_URL:'https://configured.example/return'})).toBe('https://configured.example/return');
  expect(composioCallback({PUBLISHER_FRONTEND_URL:'https://configured.example/existing-path'})).toBe('https://configured.example/existing-path');
 });
});
