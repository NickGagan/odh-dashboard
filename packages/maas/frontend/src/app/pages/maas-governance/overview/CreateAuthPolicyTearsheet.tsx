import * as React from 'react';
import { Tearsheet, TearsheetBody, TearsheetHeader } from '@patternfly/react-component-groups';
import { useMaaSGovernanceContext } from '~/app/context/MaaSGovernanceContext';
import type { MaaSAuthPolicy, MaaSModelRefSummary } from '~/app/types/subscriptions';
import PolicyForm from '~/app/pages/auth-policies/policyForm/PolicyForm';

type CreateAuthPolicyTearsheetProps = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (policy: MaaSAuthPolicy) => void;
  policyToEdit?: MaaSAuthPolicy;
  preSelectedGroups: string[];
  preSelectedModels: MaaSModelRefSummary[];
};

const CreateAuthPolicyTearsheet: React.FC<CreateAuthPolicyTearsheetProps> = ({
  isOpen,
  onClose,
  onConfirm,
  policyToEdit,
  preSelectedGroups,
  preSelectedModels,
}) => {
  const { groups, modelRefs, subscriptions, policies } = useMaaSGovernanceContext();

  if (!isOpen) {
    return null;
  }

  return (
    <Tearsheet
      isOpen
      stackLevel={1}
      onClose={onClose}
      onEscapePress={onClose}
      aria-label="Create authorization policy"
      data-testid="create-staged-auth-policy-tearsheet"
    >
      <TearsheetHeader
        title={policyToEdit ? 'Edit authorization policy' : 'Create authorization policy'}
        description="This authorization policy is staged until you finish the access wizard."
      />
      <TearsheetBody>
        <PolicyForm
          groups={groups}
          modelRefs={modelRefs}
          subscriptions={subscriptions}
          policies={policies}
          returnTo=""
          initialPolicy={policyToEdit}
          preSelectedGroups={preSelectedGroups}
          preSelectedModels={preSelectedModels}
          onStagedSubmit={onConfirm}
          onStagedCancel={onClose}
          isEmbedded
          primaryLabel={
            policyToEdit ? 'Confirm authorization changes' : 'Confirm authorization policy'
          }
        />
      </TearsheetBody>
    </Tearsheet>
  );
};

export default CreateAuthPolicyTearsheet;
