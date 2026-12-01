import * as React from 'react';
import { Button, Label, Toolbar, ToolbarContent, ToolbarItem } from '@patternfly/react-core';
import { Table, Tbody, Td, Th, Thead, Tr } from '@patternfly/react-table';
import type { MaaSSubscription } from '~/app/types/subscriptions';

type SubscriptionSelectionTableProps = {
  subscriptions: MaaSSubscription[];
  selectedName?: string;
  stagedNames?: string[];
  targetGroup?: string;
  targetGroups?: string[];
  targetModelKeys?: Set<string>;
  onEdit: (name: string) => void;
  onCreate: () => void;
};

const modelKey = (namespace: string, name: string): string => `${namespace}/${name}`;

const SubscriptionSelectionTable: React.FC<SubscriptionSelectionTableProps> = ({
  subscriptions,
  selectedName,
  stagedNames = [],
  targetGroup,
  targetGroups = [],
  targetModelKeys,
  onEdit,
  onCreate,
}) => (
  <div data-testid="subscription-selection-table">
    <Toolbar inset={{ default: 'insetNone' }}>
      <ToolbarContent>
        <ToolbarItem>
          <Button
            variant="secondary"
            onClick={onCreate}
            data-testid="create-staged-subscription-button"
          >
            Create subscription
          </Button>
        </ToolbarItem>
      </ToolbarContent>
    </Toolbar>
    <Table variant="compact" aria-label="Select a subscription">
      <Thead>
        <Tr>
          <Th>Name</Th>
          <Th>Models</Th>
          <Th>Groups</Th>
          <Th>Selection details</Th>
        </Tr>
      </Thead>
      <Tbody>
        {subscriptions.length === 0 ? (
          <Tr data-testid="subscription-selection-empty">
            <Td colSpan={5}>No subscriptions exist yet. Create one to continue.</Td>
          </Tr>
        ) : (
          subscriptions.map((subscription) => {
            const includesTargetModel = targetModelKeys
              ? subscription.modelRefs.some((ref) =>
                  targetModelKeys.has(modelKey(ref.namespace, ref.name)),
                )
              : undefined;
            const selectedGroupNames = targetGroup ? [targetGroup] : targetGroups;
            const includesTargetGroup = selectedGroupNames.length
              ? selectedGroupNames.every((name) =>
                  subscription.owner.groups.some((group) => group.name === name),
                )
              : undefined;
            return (
              <Tr
                key={subscription.name}
                data-testid={`subscription-selection-row-${subscription.name}`}
              >
                <Td>
                  {subscription.displayName ?? subscription.name}{' '}
                  {stagedNames.includes(subscription.name) && <Label color="teal">Staged</Label>}
                  {selectedName === subscription.name && <Label color="green">Selected</Label>}
                </Td>
                <Td>{subscription.modelRefs.length}</Td>
                <Td>{subscription.owner.groups.length}</Td>
                <Td>
                  {includesTargetModel !== undefined && (
                    <Label color={includesTargetModel ? 'green' : 'grey'}>
                      {includesTargetModel ? 'Includes selected models' : 'Missing selected models'}
                    </Label>
                  )}{' '}
                  {includesTargetGroup !== undefined && (
                    <Label color={includesTargetGroup ? 'green' : 'grey'}>
                      {includesTargetGroup ? 'Includes selected group' : 'Missing selected group'}
                    </Label>
                  )}
                </Td>
                <Td>
                  <Button
                    variant="secondary"
                    onClick={() => onEdit(subscription.name)}
                    data-testid={`edit-staged-subscription-${subscription.name}`}
                  >
                    Edit
                  </Button>
                </Td>
              </Tr>
            );
          })
        )}
      </Tbody>
    </Table>
  </div>
);

export default SubscriptionSelectionTable;
