import * as React from 'react';
import { Button, Label, Toolbar, ToolbarContent, ToolbarItem } from '@patternfly/react-core';
import { Table, Tbody, Td, Th, Thead, Tr } from '@patternfly/react-table';
import type { MaaSAuthPolicy } from '~/app/types/subscriptions';

type AuthPolicySelectionTableProps = {
  policies: MaaSAuthPolicy[];
  selectedName?: string;
  stagedNames?: string[];
  targetGroup?: string;
  targetGroups?: string[];
  targetModelKeys?: Set<string>;
  onEdit: (name: string) => void;
  onCreate: () => void;
};

const modelKey = (namespace: string, name: string): string => `${namespace}/${name}`;

const AuthPolicySelectionTable: React.FC<AuthPolicySelectionTableProps> = ({
  policies,
  selectedName,
  stagedNames = [],
  targetGroup,
  targetGroups = [],
  targetModelKeys,
  onEdit,
  onCreate,
}) => (
  <div data-testid="auth-policy-selection-table">
    <Toolbar inset={{ default: 'insetNone' }}>
      <ToolbarContent>
        <ToolbarItem>
          <Button
            variant="secondary"
            onClick={onCreate}
            data-testid="create-staged-auth-policy-button"
          >
            Create authorization policy
          </Button>
        </ToolbarItem>
      </ToolbarContent>
    </Toolbar>
    <Table variant="compact" aria-label="Select an authorization policy">
      <Thead>
        <Tr>
          <Th>Name</Th>
          <Th>Models</Th>
          <Th>Groups</Th>
          <Th>Selection details</Th>
        </Tr>
      </Thead>
      <Tbody>
        {policies.length === 0 ? (
          <Tr data-testid="auth-policy-selection-empty">
            <Td colSpan={5}>No authorization policies exist yet. Create one to continue.</Td>
          </Tr>
        ) : (
          policies.map((policy) => {
            const includesTargetModel = targetModelKeys
              ? policy.modelRefs.some((ref) =>
                  targetModelKeys.has(modelKey(ref.namespace, ref.name)),
                )
              : undefined;
            const selectedGroupNames = targetGroup ? [targetGroup] : targetGroups;
            const includesTargetGroup = selectedGroupNames.length
              ? selectedGroupNames.every((name) =>
                  policy.subjects.groups?.some((group) => group.name === name),
                )
              : undefined;
            return (
              <Tr key={policy.name} data-testid={`auth-policy-selection-row-${policy.name}`}>
                <Td>
                  {policy.displayName ?? policy.name}{' '}
                  {stagedNames.includes(policy.name) && <Label color="teal">Staged</Label>}
                  {selectedName === policy.name && <Label color="green">Selected</Label>}
                </Td>
                <Td>{policy.modelRefs.length}</Td>
                <Td>{policy.subjects.groups?.length ?? 0}</Td>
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
                    onClick={() => onEdit(policy.name)}
                    data-testid={`edit-staged-auth-policy-${policy.name}`}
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

export default AuthPolicySelectionTable;
