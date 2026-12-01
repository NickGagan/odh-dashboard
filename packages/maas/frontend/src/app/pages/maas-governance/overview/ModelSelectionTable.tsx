import * as React from 'react';
import { Checkbox, Label } from '@patternfly/react-core';
import { Table, Tbody, Td, Th, Thead, Tr } from '@patternfly/react-table';
import type { MaaSModelRefSummary } from '~/app/types/subscriptions';

export type ModelSelectionRow = {
  model: MaaSModelRefSummary;
  selected: boolean;
  status: 'effective' | 'subscribed' | 'authorized' | 'none';
};

type ModelSelectionTableProps = {
  models: ModelSelectionRow[];
  statusLabels: Record<ModelSelectionRow['status'], string>;
  onToggle: (model: MaaSModelRefSummary, selected: boolean) => void;
};

const ModelSelectionTable: React.FC<ModelSelectionTableProps> = ({
  models,
  statusLabels,
  onToggle,
}) => (
  <Table variant="compact" aria-label="Select models" data-testid="model-selection-table">
    <Thead>
      <Tr>
        <Th screenReaderText="Select model" />
        <Th>Model</Th>
        <Th>Current access</Th>
      </Tr>
    </Thead>
    <Tbody>
      {models.length === 0 ? (
        <Tr data-testid="model-selection-empty">
          <Td colSpan={3}>No models are registered.</Td>
        </Tr>
      ) : (
        models.map(({ model, selected, status }) => {
          const key = `${model.namespace}/${model.name}`;
          return (
            <Tr key={key} data-testid={`model-selection-row-${key}`}>
              <Td>
                <Checkbox
                  id={`model-selection-${key}`}
                  aria-label={`Select ${model.displayName ?? model.name}`}
                  isChecked={selected}
                  onChange={(_event, checked) => onToggle(model, checked)}
                />
              </Td>
              <Td>{model.displayName ?? model.name}</Td>
              <Td>
                <Label
                  color={status === 'effective' ? 'green' : status === 'none' ? 'grey' : 'orange'}
                >
                  {statusLabels[status]}
                </Label>
              </Td>
            </Tr>
          );
        })
      )}
    </Tbody>
  </Table>
);

export default ModelSelectionTable;
