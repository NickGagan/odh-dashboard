import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import ManageModelAccessTearsheet from '~/app/pages/maas-governance/overview/ManageModelAccessTearsheet';
import type {
  MaaSAuthPolicy,
  MaaSSubscription,
  ModelOverviewItem,
} from '~/app/types/subscriptions';

const mockCreateSubscription = jest.fn();
const mockUpdateSubscription = jest.fn();
const mockCreateAuthPolicy = jest.fn();
const mockUpdateAuthPolicy = jest.fn();
const mockRefresh = jest.fn();

jest.mock('~/app/context/MaaSGovernanceContext', () => ({
  useMaaSGovernanceContext: () => ({
    groups: ['risk-analysts', 'vendor-managers'],
    subscriptions: [
      {
        name: 'risk-standard',
        namespace: 'risk-models',
        phase: 'Ready',
        resourceVersion: '42',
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
      } satisfies MaaSSubscription,
    ],
    policies: [
      {
        name: 'risk-model-access',
        namespace: 'risk-models',
        phase: 'Ready',
        subjects: { groups: [{ name: 'risk-analysts' }] },
        modelRefs: [{ name: 'fraud-detector', namespace: 'risk-models' }],
      } satisfies MaaSAuthPolicy,
    ],
    refresh: mockRefresh,
  }),
}));

jest.mock('~/app/api/subscriptions', () => ({
  createSubscription: jest.fn(() => mockCreateSubscription),
  updateSubscription: jest.fn(() => mockUpdateSubscription),
}));

jest.mock('~/app/api/auth-policies', () => ({
  createAuthPolicy: jest.fn(() => mockCreateAuthPolicy),
  updateAuthPolicy: jest.fn(() => mockUpdateAuthPolicy),
}));

jest.mock('~/app/pages/subscriptions/createSubscription/CreateSubscriptionForm', () => ({
  __esModule: true,
  default: ({
    onStagedSubmit,
    subscriptionInfo,
    primaryLabel,
  }: {
    onStagedSubmit: (subscription: MaaSSubscription) => void;
    subscriptionInfo?: { subscription: MaaSSubscription };
    primaryLabel: string;
  }) => (
    <button
      type="button"
      onClick={() =>
        onStagedSubmit(
          subscriptionInfo?.subscription ?? {
            name: 'new-risk-subscription',
            namespace: 'risk-models',
            owner: { groups: [{ name: 'vendor-managers' }] },
            modelRefs: [{ name: 'fraud-detector', namespace: 'risk-models', tokenRateLimits: [] }],
          },
        )
      }
    >
      {primaryLabel}
    </button>
  ),
}));

jest.mock('~/app/pages/auth-policies/policyForm/PolicyForm', () => ({
  __esModule: true,
  default: ({
    onStagedSubmit,
    initialPolicy,
    primaryLabel,
  }: {
    onStagedSubmit: (policy: MaaSAuthPolicy) => void;
    initialPolicy?: MaaSAuthPolicy;
    primaryLabel: string;
  }) => (
    <button
      type="button"
      onClick={() =>
        onStagedSubmit(
          initialPolicy ?? {
            name: 'new-risk-policy',
            namespace: 'risk-models',
            subjects: { groups: [{ name: 'vendor-managers' }] },
            modelRefs: [{ name: 'fraud-detector', namespace: 'risk-models' }],
          },
        )
      }
    >
      {primaryLabel}
    </button>
  ),
}));

const model: ModelOverviewItem = {
  id: 'fraud-detector',
  namespace: 'risk-models',
  modelDetails: { displayName: 'Fraud detector', phase: 'Ready' },
  subscriptions: [],
  authPolicies: [],
};

const renderTearsheet = () =>
  render(
    <MemoryRouter>
      <ManageModelAccessTearsheet model={model} onClose={jest.fn()}>
        <div>Overview content</div>
      </ManageModelAccessTearsheet>
    </MemoryRouter>,
  );

const goToReview = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  const groupInput = screen.getByRole('combobox', { name: 'Select groups' });
  await userEvent.click(groupInput);
  await userEvent.type(groupInput, 'vendor');
  await userEvent.keyboard('{Enter}{Enter}');
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  await userEvent.click(screen.getByTestId('edit-staged-subscription-risk-standard'));
  await userEvent.click(screen.getByRole('button', { name: 'Confirm subscription changes' }));
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  await userEvent.click(screen.getByTestId('edit-staged-auth-policy-risk-model-access'));
  await userEvent.click(screen.getByRole('button', { name: 'Confirm authorization changes' }));
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
};

describe('ManageModelAccessTearsheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('opens a wizard tearsheet and explains current effective access', () => {
    renderTearsheet();

    expect(screen.getByTestId('manage-model-access-tearsheet')).toBeInTheDocument();
    expect(screen.getByText('Manage access and rate limits')).toBeInTheDocument();
    expect(screen.getByText('How model access works')).toBeInTheDocument();
    expect(screen.getAllByText('risk-analysts').length).toBeGreaterThan(0);
    expect(screen.getAllByText('vendor-managers').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Can access').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Subscribed, not authorized').length).toBeGreaterThan(0);
  });

  it('guides the user through existing resources and applies both writes', async () => {
    mockUpdateSubscription.mockResolvedValue({});
    mockUpdateAuthPolicy.mockResolvedValue({});
    renderTearsheet();
    await goToReview();

    expect(
      screen.getByText('Update risk-standard to include the selected groups'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Update risk-model-access to include the selected groups'),
    ).toBeInTheDocument();
    expect(screen.getByText('vendor-managers')).toBeInTheDocument();
    expect(screen.getByText('Will be able to access this model')).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('grant-model-access'));

    expect(mockUpdateSubscription).toHaveBeenCalledTimes(1);
    expect(mockUpdateAuthPolicy).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Access changes applied')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('opens an existing subscription in a staged edit tearsheet', async () => {
    renderTearsheet();

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    const groupInput = screen.getByRole('combobox', { name: 'Select groups' });
    await userEvent.click(groupInput);
    await userEvent.type(groupInput, 'vendor');
    await userEvent.keyboard('{Enter}{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByTestId('subscription-selection-table')).toBeInTheDocument();
    expect(screen.getByText('risk-standard')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('edit-staged-subscription-risk-standard'));

    expect(screen.getByText('Edit subscription')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Confirm subscription changes' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('This subscription is staged until you finish the access wizard.'),
    ).toBeInTheDocument();
  });

  it('reports partial success when one write fails', async () => {
    mockUpdateSubscription.mockResolvedValue({});
    mockUpdateAuthPolicy.mockRejectedValue(new Error('Policy conflict'));
    renderTearsheet();
    await goToReview();

    await userEvent.click(screen.getByTestId('grant-model-access'));

    expect(await screen.findByText('Changes were partially applied')).toBeInTheDocument();
    expect(screen.getByText('Policy conflict')).toBeInTheDocument();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('allows retry when both writes fail', async () => {
    mockUpdateSubscription.mockRejectedValue(new Error('Subscription conflict'));
    mockUpdateAuthPolicy.mockRejectedValue(new Error('Policy conflict'));
    renderTearsheet();
    await goToReview();

    await userEvent.click(screen.getByTestId('grant-model-access'));

    expect(await screen.findByText('Access changes failed')).toBeInTheDocument();
    expect(screen.getByText('Subscription conflict')).toBeInTheDocument();
    expect(screen.getByText('Policy conflict')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Grant access' })).toBeInTheDocument();
  });
});
