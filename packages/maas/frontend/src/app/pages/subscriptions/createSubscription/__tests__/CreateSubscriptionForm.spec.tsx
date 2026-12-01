import * as React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import type {
  MaaSAuthPolicy,
  MaaSModelRefSummary,
  MaaSSubscription,
} from '~/app/types/subscriptions';
import CreateSubscriptionForm from '~/app/pages/subscriptions/createSubscription/CreateSubscriptionForm';

jest.mock('~/app/context/MaaSGovernanceContext', () => ({
  useMaaSGovernanceContext: () => ({ refresh: jest.fn() }),
}));

jest.mock('@odh-dashboard/plugin-core/areas', () => ({
  SupportedArea: { INFERENCE_PRIORITY_FIELD: 'inference-priority-field' },
  useIsAreaAvailable: () => ({ status: true }),
}));

jest.mock('~/app/shared/MaasModelsSection', () => ({
  __esModule: true,
  default: ({ modelRefSummaries }: { modelRefSummaries: MaaSModelRefSummary[] }) => (
    <div data-testid="subscription-models">
      {modelRefSummaries.map((model) => (
        <span key={`${model.namespace}/${model.name}`}>{model.displayName ?? model.name}</span>
      ))}
    </div>
  ),
}));

const modelRefs: MaaSModelRefSummary[] = [
  {
    name: 'existing-model',
    namespace: 'existing-namespace',
    displayName: 'Existing model',
    modelRef: { kind: 'MaaSModelRef', name: 'existing-model' },
  },
  {
    name: 'selected-model',
    namespace: 'selected-namespace',
    displayName: 'Selected model',
    modelRef: { kind: 'MaaSModelRef', name: 'selected-model' },
  },
];

const subscription: MaaSSubscription = {
  name: 'existing-subscription',
  namespace: 'existing-namespace',
  resourceVersion: '42',
  owner: { groups: [{ name: 'existing-group' }] },
  modelRefs: [
    {
      name: 'existing-model',
      namespace: 'existing-namespace',
      tokenRateLimits: [{ limit: 1000, window: '1m' }],
    },
  ],
};

describe('CreateSubscriptionForm', () => {
  it('includes wizard-selected models when editing an existing subscription', () => {
    render(
      <MemoryRouter>
        <CreateSubscriptionForm
          groups={['existing-group', 'selected-group']}
          modelRefs={modelRefs}
          subscriptions={[subscription]}
          policies={[] as MaaSAuthPolicy[]}
          subscriptionInfo={{ subscription, modelRefs, authPolicies: [] }}
          returnTo=""
          preSelectedGroups={['selected-group']}
          preSelectedModels={[modelRefs[1]]}
          isEmbedded
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('subscription-models')).toHaveTextContent('Existing model');
    expect(screen.getByTestId('subscription-models')).toHaveTextContent('Selected model');
  });
});
