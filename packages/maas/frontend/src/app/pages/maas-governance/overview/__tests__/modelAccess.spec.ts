import {
  buildModelAccessGroups,
  getPoliciesForModel,
  getSubscriptionsForModel,
} from '~/app/pages/maas-governance/overview/modelAccess';
import type { MaaSAuthPolicy, MaaSSubscription } from '~/app/types/subscriptions';

const model = { id: 'fraud-detector', namespace: 'risk-models' };

const subscription: MaaSSubscription = {
  name: 'risk-standard',
  namespace: 'risk-models',
  owner: {
    groups: [{ name: 'risk-analysts' }, { name: 'vendor-managers' }],
  },
  modelRefs: [
    {
      name: 'fraud-detector',
      namespace: 'risk-models',
      tokenRateLimits: [{ limit: 2000000, window: '1h' }],
    },
  ],
};

const policy: MaaSAuthPolicy = {
  name: 'risk-model-access',
  namespace: 'risk-models',
  subjects: { groups: [{ name: 'risk-analysts' }] },
  modelRefs: [{ name: 'fraud-detector', namespace: 'risk-models' }],
};

describe('model access', () => {
  it('filters resources to the selected model', () => {
    const otherSubscription = {
      ...subscription,
      name: 'other-subscription',
      modelRefs: [{ ...subscription.modelRefs[0], name: 'other-model' }],
    };

    expect(getSubscriptionsForModel([subscription, otherSubscription], model)).toEqual([
      subscription,
    ]);
    expect(getPoliciesForModel([policy], model)).toEqual([policy]);
  });

  it('derives effective and partial group access', () => {
    const groups = buildModelAccessGroups([subscription], [policy]);

    expect(groups).toEqual([
      expect.objectContaining({ name: 'risk-analysts', status: 'effective' }),
      expect.objectContaining({ name: 'vendor-managers', status: 'subscribed' }),
    ]);
  });
});
