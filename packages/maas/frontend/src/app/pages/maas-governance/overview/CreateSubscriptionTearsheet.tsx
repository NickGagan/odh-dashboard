import * as React from 'react';
import { Tearsheet, TearsheetBody, TearsheetHeader } from '@patternfly/react-component-groups';
import { useMaaSGovernanceContext } from '~/app/context/MaaSGovernanceContext';
import type { MaaSModelRefSummary, MaaSSubscription } from '~/app/types/subscriptions';
import CreateSubscriptionForm from '~/app/pages/subscriptions/createSubscription/CreateSubscriptionForm';

type CreateSubscriptionTearsheetProps = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (subscription: MaaSSubscription) => void;
  subscriptionToEdit?: MaaSSubscription;
  preSelectedGroups: string[];
  preSelectedModels: MaaSModelRefSummary[];
};

const CreateSubscriptionTearsheet: React.FC<CreateSubscriptionTearsheetProps> = ({
  isOpen,
  onClose,
  onConfirm,
  subscriptionToEdit,
  preSelectedGroups,
  preSelectedModels,
}) => {
  const { groups, modelRefs, subscriptions, policies } = useMaaSGovernanceContext();
  const subscriptionInfo = subscriptionToEdit
    ? {
        subscription: subscriptionToEdit,
        modelRefs,
        authPolicies: policies,
      }
    : undefined;

  if (!isOpen) {
    return null;
  }

  return (
    <Tearsheet
      isOpen
      stackLevel={1}
      onClose={onClose}
      onEscapePress={onClose}
      aria-label="Create subscription"
      data-testid="create-staged-subscription-tearsheet"
    >
      <TearsheetHeader
        title={subscriptionToEdit ? 'Edit subscription' : 'Create subscription'}
        description="This subscription is staged until you finish the access wizard."
      />
      <TearsheetBody>
        <CreateSubscriptionForm
          groups={groups}
          modelRefs={modelRefs}
          subscriptions={subscriptions}
          policies={policies}
          returnTo=""
          subscriptionInfo={subscriptionInfo}
          preSelectedGroups={preSelectedGroups}
          preSelectedModels={preSelectedModels}
          onStagedSubmit={onConfirm}
          onStagedCancel={onClose}
          isEmbedded
          primaryLabel={
            subscriptionToEdit ? 'Confirm subscription changes' : 'Confirm subscription'
          }
          defaultCreateAuthPolicy={false}
        />
      </TearsheetBody>
    </Tearsheet>
  );
};

export default CreateSubscriptionTearsheet;
