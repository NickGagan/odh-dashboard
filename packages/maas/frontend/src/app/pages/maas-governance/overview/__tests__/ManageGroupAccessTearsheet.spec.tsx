import * as React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import ManageGroupAccessTearsheet from '~/app/pages/maas-governance/overview/ManageGroupAccessTearsheet';
import type {
  MaaSAuthPolicy,
  MaaSModelRefSummary,
  MaaSSubscription,
} from '~/app/types/subscriptions';

const mockCreateSubscription = jest.fn();
const mockUpdateSubscription = jest.fn();
const mockCreateAuthPolicy = jest.fn();
const mockUpdateAuthPolicy = jest.fn();
const mockRefresh = jest.fn();

jest.mock('~/app/context/MaaSGovernanceContext', () => ({
  useMaaSGovernanceContext: () => ({
    groups: ['risk-analysts', 'vendor-managers'],
    modelRefs: [
      {
        name: 'fraud-detector',
        namespace: 'risk-models',
        displayName: 'Fraud detector',
        modelRef: { kind: 'Model', name: 'fraud-detector' },
      } satisfies MaaSModelRefSummary,
    ],
    subscriptions: [
      {
        name: 'risk-standard',
        namespace: 'risk-models',
        resourceVersion: '42',
        owner: { groups: [{ name: 'risk-analysts' }] },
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
          subscriptionInfo?.subscription
            ? {
                ...subscriptionInfo.subscription,
                owner: {
                  groups: [
                    ...subscriptionInfo.subscription.owner.groups,
                    { name: 'vendor-managers' },
                  ],
                },
              }
            : {
                name: 'new-risk-subscription',
                namespace: 'risk-models',
                owner: { groups: [{ name: 'vendor-managers' }] },
                modelRefs: [
                  { name: 'fraud-detector', namespace: 'risk-models', tokenRateLimits: [] },
                ],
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
          initialPolicy
            ? {
                ...initialPolicy,
                subjects: {
                  groups: [...(initialPolicy.subjects.groups ?? []), { name: 'vendor-managers' }],
                },
              }
            : {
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

const renderTearsheet = () =>
  render(
    <MemoryRouter>
      <ManageGroupAccessTearsheet onClose={jest.fn()}>
        <div>Overview content</div>
      </ManageGroupAccessTearsheet>
    </MemoryRouter>,
  );

describe('ManageGroupAccessTearsheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows current group access by model', async () => {
    renderTearsheet();

    await userEvent.click(screen.getByRole('radio', { name: 'Select risk-analysts' }));

    expect(screen.getByTestId('group-selection-table')).toBeInTheDocument();
    expect(screen.getByTestId('group-models-table-risk-analysts')).toBeInTheDocument();
    const groupModels = within(screen.getByTestId('group-models-table-risk-analysts'));
    expect(groupModels.getByText('Fraud detector')).toBeInTheDocument();
    expect(groupModels.getByText('Can access')).toBeInTheDocument();
    expect(groupModels.getByText('2,000,000 / 1 hour')).toBeInTheDocument();
  });

  it('guides a group through model, resource, and review steps', async () => {
    mockUpdateSubscription.mockResolvedValue({});
    mockUpdateAuthPolicy.mockResolvedValue({});
    renderTearsheet();

    await userEvent.click(screen.getByRole('radio', { name: 'Select vendor-managers' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByTestId('model-selection-table')).toBeInTheDocument();
    expect(screen.getByText('No access')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Fraud detector' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByTestId('edit-staged-subscription-risk-standard'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm subscription changes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByTestId('edit-staged-auth-policy-risk-model-access'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm authorization changes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('vendor-managers')).toBeInTheDocument();
    expect(screen.getByText('Fraud detector')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Update risk-standard to include vendor-managers and any missing selected models',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Update risk-model-access to include vendor-managers and any missing selected models',
      ),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('grant-group-access'));

    expect(mockUpdateSubscription).toHaveBeenCalledTimes(1);
    expect(mockUpdateAuthPolicy).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Group access applied')).toBeInTheDocument();
  });

  it('stages newly created resources and creates them only on review', async () => {
    mockCreateSubscription.mockResolvedValue({});
    mockCreateAuthPolicy.mockResolvedValue({});
    renderTearsheet();

    await userEvent.click(screen.getByRole('radio', { name: 'Select vendor-managers' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Fraud detector' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByTestId('subscription-selection-table')).toBeInTheDocument();
    expect(screen.getByText('risk-standard')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('create-staged-subscription-button'));
    expect(screen.getByText('Confirm subscription')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm subscription' }));
    expect(screen.getByText('new-risk-subscription')).toBeInTheDocument();
    expect(screen.getByText('Staged')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('auth-policy-selection-table')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('create-staged-auth-policy-button'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm authorization policy' }));
    expect(screen.getByText('new-risk-policy')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(mockCreateSubscription).not.toHaveBeenCalled();
    expect(mockCreateAuthPolicy).not.toHaveBeenCalled();
    expect(
      screen.getByText('Create new-risk-subscription for vendor-managers with 1 model'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Create new-risk-policy for vendor-managers with 1 model'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('grant-group-access'));

    expect(mockCreateSubscription).toHaveBeenCalledTimes(1);
    expect(mockCreateAuthPolicy).toHaveBeenCalledTimes(1);
    expect(mockUpdateSubscription).not.toHaveBeenCalled();
    expect(mockUpdateAuthPolicy).not.toHaveBeenCalled();
    expect(await screen.findByText('Group access applied')).toBeInTheDocument();
  });

  it('edits existing resources in stacked tearsheets and stages updates', async () => {
    mockUpdateSubscription.mockResolvedValue({});
    mockUpdateAuthPolicy.mockResolvedValue({});
    renderTearsheet();

    await userEvent.click(screen.getByRole('radio', { name: 'Select vendor-managers' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Fraud detector' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    await userEvent.click(screen.getByTestId('edit-staged-subscription-risk-standard'));
    expect(screen.getByText('Confirm subscription changes')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm subscription changes' }));
    expect(screen.getByText('Staged')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByTestId('edit-staged-auth-policy-risk-model-access'));
    expect(screen.getByText('Confirm authorization changes')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm authorization changes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(mockUpdateSubscription).not.toHaveBeenCalled();
    expect(mockUpdateAuthPolicy).not.toHaveBeenCalled();
    expect(screen.getByText(/Update risk-standard/)).toBeInTheDocument();
    expect(screen.getByText(/Update risk-model-access/)).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('grant-group-access'));

    expect(mockUpdateSubscription).toHaveBeenCalledTimes(1);
    expect(mockUpdateAuthPolicy).toHaveBeenCalledTimes(1);
    expect(mockCreateSubscription).not.toHaveBeenCalled();
    expect(mockCreateAuthPolicy).not.toHaveBeenCalled();
  });
});
