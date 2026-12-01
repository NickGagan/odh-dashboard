import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import OverviewTab from '~/app/pages/maas-governance/OverviewTab';
import type { ModelOverviewItem } from '~/app/types/subscriptions';

jest.mock('@odh-dashboard/internal/components/table/TableRowTitleDescription', () => {
  const MockTableRowTitleDescription: React.FC<{ title: React.ReactNode }> = ({ title }) => (
    <div>{title}</div>
  );
  MockTableRowTitleDescription.displayName = 'MockTableRowTitleDescription';
  return { __esModule: true, default: MockTableRowTitleDescription };
});

jest.mock('~/app/context/MaaSGovernanceContext', () => ({
  useMaaSGovernanceContext: () => ({
    groups: ['risk-analysts'],
    modelRefs: [
      {
        name: 'fraud-detector',
        namespace: 'risk-models',
        modelRef: { kind: 'Model', name: 'fraud-detector' },
      },
    ],
    overviewRows: [
      {
        id: 'fraud-detector',
        namespace: 'risk-models',
        modelDetails: { displayName: 'Fraud detector', phase: 'Ready' },
        subscriptions: [],
        authPolicies: [],
      } satisfies ModelOverviewItem,
    ],
    overviewLoaded: true,
    overviewError: undefined,
    subscriptions: [
      {
        name: 'risk-standard',
        namespace: 'risk-models',
        owner: { groups: [{ name: 'risk-analysts' }] },
        modelRefs: [
          {
            name: 'fraud-detector',
            namespace: 'risk-models',
            tokenRateLimits: [],
          },
        ],
      },
    ],
    policies: [
      {
        name: 'risk-model-access',
        namespace: 'risk-models',
        subjects: { groups: [{ name: 'risk-analysts' }] },
        modelRefs: [{ name: 'fraud-detector', namespace: 'risk-models' }],
      },
    ],
    refresh: jest.fn(),
  }),
}));

describe('OverviewTab', () => {
  it('shows merged access details in the models table', () => {
    render(
      <MemoryRouter>
        <OverviewTab />
      </MemoryRouter>,
    );

    expect(screen.getByText('Access details')).toBeInTheDocument();
    expect(screen.getByText('0 subscriptions')).toBeInTheDocument();
    expect(screen.getByText('0 authorization policies')).toBeInTheDocument();
    expect(screen.queryByText('Subscriptions', { selector: 'th' })).not.toBeInTheDocument();
    expect(
      screen.queryByText('Authorization policies', { selector: 'th' }),
    ).not.toBeInTheDocument();
  });

  it('opens the group-centric access tearsheet from the toolbar', async () => {
    render(
      <MemoryRouter>
        <OverviewTab />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByTestId('toolbar-manage-group-access-button'));

    expect(screen.getByTestId('manage-group-access-tearsheet')).toBeInTheDocument();
    expect(screen.getAllByText('Manage group access').length).toBeGreaterThan(0);
    expect(screen.getByText('Choose the group')).toBeInTheDocument();
  });

  it('opens the manage access tearsheet from a model row', async () => {
    render(
      <MemoryRouter>
        <OverviewTab />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Fraud detector' }));

    expect(screen.getByTestId('manage-model-access-tearsheet')).toBeInTheDocument();
    expect(screen.getByText('Manage access and rate limits')).toBeInTheDocument();
    expect(screen.getByTestId('model-access-groups-table')).toBeInTheDocument();
  });

  it('keeps resource creation actions in the toolbar rather than the model row menu', async () => {
    render(
      <MemoryRouter>
        <OverviewTab />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Kebab toggle' }));

    expect(screen.getByText('Manage access and rate limits')).toBeInTheDocument();
    expect(screen.getAllByText('Create subscription')).toHaveLength(1);
    expect(screen.getAllByText('Create authorization policy')).toHaveLength(1);
  });
});
