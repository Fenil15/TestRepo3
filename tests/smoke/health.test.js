const request = require('supertest');
const app = require('../../src/app');

describe('GET /health', () => {
  it('responds 200', async () => {
    await request(app).get('/health').expect(200);
  });
});
