import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mockAssistantHelp } from './assistant';

describe('Bola in the mock', () => {
  const sales = ['view_sales', 'create_sales', 'view_customers', 'view_credit', 'view_analytics'];

  it('links and gives steps only for what the role allows', () => {
    assert.deepEqual(mockAssistantHelp('Take me to overdue credits', sales)?.blocks?.[1], { type: 'link', label: 'Open overdue credits', href: '/credits?filter=overdue' });
    const how = mockAssistantHelp('How do I record a sale?', sales)?.blocks?.[1];
    assert.equal(how?.type === 'steps' && how.title, 'Record a sale');
    assert.equal(mockAssistantHelp('Take me to inventory', sales), null);
  });

  it('greets, and leaves data questions to Ask', () => {
    assert.match(mockAssistantHelp('Hello', sales)?.narrative ?? '', /Bola/);
    assert.equal(mockAssistantHelp('How are sales this month?', sales), null);
  });

  it('tells people without analytics what it can do instead', () => {
    assert.match(mockAssistantHelp('What was revenue?', ['view_customers'])?.narrative ?? '', /take you to a page/);
  });
});
