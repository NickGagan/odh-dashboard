import * as React from 'react';
import { Label, Radio } from '@patternfly/react-core';
import { ExpandableRowContent, Table, Tbody, Td, Th, Thead, Tr } from '@patternfly/react-table';
import type { MaaSModelRefSummary } from '~/app/types/subscriptions';

export type GroupModelAccess = {
  model: MaaSModelRefSummary;
  status: 'effective' | 'subscribed' | 'authorized' | 'none';
  rateLimit: string;
};

export type GroupAccessRow = {
  name: string;
  models: GroupModelAccess[];
};

type GroupSelectionTableProps = {
  groups: GroupAccessRow[];
  selectedGroup?: string;
  statusLabels: Record<GroupModelAccess['status'], string>;
  onSelect: (group: string) => void;
};

const GroupSelectionTable: React.FC<GroupSelectionTableProps> = ({
  groups,
  selectedGroup,
  statusLabels,
  onSelect,
}) => {
  const [expandedGroups, setExpandedGroups] = React.useState<Set<string>>(new Set());

  const toggleGroup = (group: string) =>
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });

  return (
    <Table variant="compact" aria-label="Select a group" data-testid="group-selection-table">
      <Thead>
        <Tr>
          <Th screenReaderText="Expand group" />
          <Th screenReaderText="Select group" />
          <Th>Group</Th>
          <Th>Current access</Th>
        </Tr>
      </Thead>
      {groups.map((group, rowIndex) => {
        const isExpanded = expandedGroups.has(group.name) || selectedGroup === group.name;
        const accessibleCount = group.models.filter((model) => model.status === 'effective').length;
        return (
          <Tbody
            key={group.name}
            isExpanded={isExpanded}
            data-testid={`group-selection-row-${group.name}`}
          >
            <Tr>
              <Td
                expand={{
                  rowIndex,
                  isExpanded,
                  onToggle: () => toggleGroup(group.name),
                }}
              />
              <Td>
                <Radio
                  name="group-selection"
                  id={`group-selection-${group.name}`}
                  aria-label={`Select ${group.name}`}
                  isChecked={selectedGroup === group.name}
                  onChange={() => onSelect(group.name)}
                />
              </Td>
              <Td>{group.name}</Td>
              <Td>
                {accessibleCount} of {group.models.length} models accessible
              </Td>
            </Tr>
            <Tr isExpanded={isExpanded}>
              <Td colSpan={4}>
                <ExpandableRowContent>
                  <Table
                    variant="compact"
                    borders={false}
                    aria-label={`Models for ${group.name}`}
                    data-testid={`group-models-table-${group.name}`}
                  >
                    <Thead>
                      <Tr>
                        <Th>Model</Th>
                        <Th>Current access</Th>
                        <Th>Current rate limit</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {group.models.length === 0 ? (
                        <Tr>
                          <Td colSpan={3}>No models are registered.</Td>
                        </Tr>
                      ) : (
                        group.models.map((model) => (
                          <Tr key={`${model.model.namespace}/${model.model.name}`}>
                            <Td>{model.model.displayName ?? model.model.name}</Td>
                            <Td>
                              <Label
                                color={
                                  model.status === 'effective'
                                    ? 'green'
                                    : model.status === 'none'
                                      ? 'grey'
                                      : 'orange'
                                }
                              >
                                {statusLabels[model.status]}
                              </Label>
                            </Td>
                            <Td>{model.rateLimit}</Td>
                          </Tr>
                        ))
                      )}
                    </Tbody>
                  </Table>
                </ExpandableRowContent>
              </Td>
            </Tr>
          </Tbody>
        );
      })}
    </Table>
  );
};

export default GroupSelectionTable;
