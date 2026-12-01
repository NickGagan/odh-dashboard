import * as React from 'react';
import {
  ActionList,
  ActionListGroup,
  ActionListItem,
  Alert,
  Button,
  Content,
  ContentVariants,
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Stack,
  StackItem,
  Wizard,
  WizardFooterWrapper,
  WizardHeader,
  WizardStep,
  useWizardContext,
} from '@patternfly/react-core';
import { Tearsheet } from '@patternfly/react-component-groups';
import { APIOptions } from 'mod-arch-core';
import { createAuthPolicy, updateAuthPolicy } from '~/app/api/auth-policies';
import { createSubscription, updateSubscription } from '~/app/api/subscriptions';
import { useMaaSGovernanceContext } from '~/app/context/MaaSGovernanceContext';
import type { CreatePolicyRequest, UpdatePolicyRequest } from '~/app/types/auth-policies';
import type {
  CreateSubscriptionRequest,
  MaaSAuthPolicy,
  MaaSModelRefSummary,
  MaaSSubscription,
  ModelSubscriptionRef,
  UpdateSubscriptionRequest,
} from '~/app/types/subscriptions';
import { formatTokenLimits } from '~/app/utilities/rateLimits';
import styles from './ManageAccessWizard.module.scss';
import AuthPolicySelectionTable from './AuthPolicySelectionTable';
import SubscriptionSelectionTable from './SubscriptionSelectionTable';
import GroupSelectionTable from './GroupSelectionTable';
import ModelSelectionTable from './ModelSelectionTable';
import CreateAuthPolicyTearsheet from './CreateAuthPolicyTearsheet';
import CreateSubscriptionTearsheet from './CreateSubscriptionTearsheet';

type ManageGroupAccessTearsheetProps = {
  onClose: () => void;
  children: React.ReactNode;
};

type ApplyResult = {
  status: 'success' | 'partial' | 'error';
  subscriptionError?: string;
  policyError?: string;
};

type GroupModelStatus = 'effective' | 'subscribed' | 'authorized' | 'none';

const statusLabel: Record<GroupModelStatus, string> = {
  effective: 'Can access',
  subscribed: 'Subscribed, not authorized',
  authorized: 'Authorized, not subscribed',
  none: 'No access',
};

const modelKey = (namespace: string, name: string): string => `${namespace}/${name}`;

const isModelRef = (
  ref: ModelSubscriptionRef | { name: string; namespace: string },
  model: MaaSModelRefSummary,
): boolean => modelKey(ref.namespace, ref.name) === modelKey(model.namespace, model.name);

const getGroupModelStatus = (
  group: string,
  model: MaaSModelRefSummary,
  subscriptions: MaaSSubscription[],
  policies: MaaSAuthPolicy[],
): GroupModelStatus => {
  const isSubscribed = subscriptions.some(
    (subscription) =>
      subscription.owner.groups.some((item) => item.name === group) &&
      subscription.modelRefs.some((ref) => isModelRef(ref, model)),
  );
  const isAuthorized = policies.some(
    (policy) =>
      policy.subjects.groups?.some((item) => item.name === group) &&
      policy.modelRefs.some((ref) => isModelRef(ref, model)),
  );
  return isSubscribed
    ? isAuthorized
      ? 'effective'
      : 'subscribed'
    : isAuthorized
      ? 'authorized'
      : 'none';
};

const getErrorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

const StepIntro: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <Stack hasGutter className="pf-v6-u-mb-md">
    <StackItem>
      <Content component={ContentVariants.h2}>{title}</Content>
    </StackItem>
    <StackItem>
      <Content component={ContentVariants.p}>{children}</Content>
    </StackItem>
  </Stack>
);

type WizardFooterProps = {
  onClose: () => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  isCompleted: boolean;
  disabledSteps: string[];
};

const WizardFooter: React.FC<WizardFooterProps> = ({
  onClose,
  onSubmit,
  isSubmitting,
  isCompleted,
  disabledSteps,
}) => {
  const { activeStep, steps, goToNextStep, goToPrevStep } = useWizardContext();
  const isFirstStep = activeStep.index === 1;
  const isLastStep = activeStep.index === steps.length;
  const isNextDisabled = disabledSteps.includes(String(activeStep.id));

  return (
    <WizardFooterWrapper>
      <ActionList>
        <ActionListGroup>
          <ActionListItem>
            <Button
              variant="secondary"
              onClick={goToPrevStep}
              isDisabled={isFirstStep || isSubmitting}
            >
              Back
            </Button>
          </ActionListItem>
          <ActionListItem>
            {isLastStep ? (
              <Button
                variant="primary"
                onClick={isCompleted ? onClose : onSubmit}
                isLoading={isSubmitting}
                isDisabled={isSubmitting || (!isCompleted && isNextDisabled)}
                data-testid="grant-group-access"
              >
                {isCompleted ? 'Close' : 'Grant access'}
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={goToNextStep}
                isDisabled={isSubmitting || isNextDisabled}
              >
                Next
              </Button>
            )}
          </ActionListItem>
        </ActionListGroup>
        <ActionListGroup>
          <ActionListItem>
            <Button variant="link" onClick={onClose} isDisabled={isSubmitting}>
              Cancel
            </Button>
          </ActionListItem>
        </ActionListGroup>
      </ActionList>
    </WizardFooterWrapper>
  );
};

const ManageGroupAccessTearsheet: React.FC<ManageGroupAccessTearsheetProps> = ({
  onClose,
  children,
}) => {
  const { groups, modelRefs, subscriptions, policies, refresh } = useMaaSGovernanceContext();
  const [selectedGroup, setSelectedGroup] = React.useState('');
  const [selectedModels, setSelectedModels] = React.useState<MaaSModelRefSummary[]>([]);
  const [stagedSubscriptions, setStagedSubscriptions] = React.useState<MaaSSubscription[]>([]);
  const [stagedPolicies, setStagedPolicies] = React.useState<MaaSAuthPolicy[]>([]);
  const [subscriptionToEdit, setSubscriptionToEdit] = React.useState<MaaSSubscription>();
  const [policyToEdit, setPolicyToEdit] = React.useState<MaaSAuthPolicy>();
  const [isCreateSubscriptionOpen, setIsCreateSubscriptionOpen] = React.useState(false);
  const [isCreateAuthPolicyOpen, setIsCreateAuthPolicyOpen] = React.useState(false);
  const [selectedSubscriptionName, setSelectedSubscriptionName] = React.useState('');
  const [selectedPolicyName, setSelectedPolicyName] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [applyResult, setApplyResult] = React.useState<ApplyResult | null>(null);

  const selectedModelKeys = React.useMemo(
    () => new Set(selectedModels.map((model) => modelKey(model.namespace, model.name))),
    [selectedModels],
  );

  const groupAccessRows = React.useMemo(
    () =>
      groups.map((group) => ({
        name: group,
        models: modelRefs.map((model) => {
          const matchingRefs = subscriptions
            .filter(
              (subscription) =>
                subscription.owner.groups.some((item) => item.name === group) &&
                subscription.modelRefs.some((ref) => isModelRef(ref, model)),
            )
            .flatMap((subscription) =>
              subscription.modelRefs.filter((ref) => isModelRef(ref, model)),
            );
          return {
            model,
            status: getGroupModelStatus(group, model, subscriptions, policies),
            rateLimit: [
              ...new Set(matchingRefs.map((ref) => formatTokenLimits(ref.tokenRateLimits))),
            ].join(' | '),
          };
        }),
      })),
    [groups, modelRefs, subscriptions, policies],
  );

  const modelSelectionRows = React.useMemo(
    () =>
      modelRefs.map((model) => ({
        model,
        selected: selectedModelKeys.has(modelKey(model.namespace, model.name)),
        status: getGroupModelStatus(selectedGroup, model, subscriptions, policies),
      })),
    [modelRefs, selectedModelKeys, selectedGroup, subscriptions, policies],
  );

  const stagedSubscriptionNames = React.useMemo(
    () => stagedSubscriptions.map((subscription) => subscription.name),
    [stagedSubscriptions],
  );
  const stagedPolicyNames = React.useMemo(
    () => stagedPolicies.map((policy) => policy.name),
    [stagedPolicies],
  );
  const allSubscriptions = React.useMemo(
    () => [
      ...stagedSubscriptions,
      ...subscriptions.filter(
        (subscription) => !stagedSubscriptionNames.includes(subscription.name),
      ),
    ],
    [stagedSubscriptions, stagedSubscriptionNames, subscriptions],
  );
  const allPolicies = React.useMemo(
    () => [
      ...stagedPolicies,
      ...policies.filter((policy) => !stagedPolicyNames.includes(policy.name)),
    ],
    [stagedPolicies, stagedPolicyNames, policies],
  );

  const selectedSubscription = allSubscriptions.find(
    (subscription) => subscription.name === selectedSubscriptionName,
  );
  const selectedPolicy = allPolicies.find((policy) => policy.name === selectedPolicyName);
  const isStagedSubscription = stagedSubscriptionNames.includes(selectedSubscriptionName);
  const isStagedPolicy = stagedPolicyNames.includes(selectedPolicyName);
  const isSubscriptionNew = !subscriptions.some(
    (subscription) => subscription.name === selectedSubscriptionName,
  );
  const isPolicyNew = !policies.some((policy) => policy.name === selectedPolicyName);

  const predictedSubscription = selectedSubscription;
  const predictedPolicy = selectedPolicy;

  const isGroupStepValid = selectedGroup.length > 0;
  const isModelsStepValid = selectedModels.length > 0;
  const isSubscriptionStepValid = !!selectedSubscription;
  const isPolicyStepValid = !!selectedPolicy;
  const isReviewValid =
    isGroupStepValid && isModelsStepValid && isSubscriptionStepValid && isPolicyStepValid;

  const disabledSteps = React.useMemo(() => {
    const disabled: string[] = [];
    if (!isGroupStepValid) {
      disabled.push('group');
    }
    if (!isModelsStepValid) {
      disabled.push('models');
    }
    if (!isSubscriptionStepValid) {
      disabled.push('subscription');
    }
    if (!isPolicyStepValid) {
      disabled.push('authorization');
    }
    if (!isReviewValid) {
      disabled.push('review');
    }
    return disabled;
  }, [
    isGroupStepValid,
    isModelsStepValid,
    isSubscriptionStepValid,
    isPolicyStepValid,
    isReviewValid,
  ]);

  const subscriptionWrite = predictedSubscription;
  const policyWrite = predictedPolicy;

  const handleApply = async () => {
    setIsSubmitting(true);
    setApplyResult(null);
    const apiOptions: APIOptions = {};
    let subscriptionSucceeded = false;
    let policySucceeded = false;
    let subscriptionError: string | undefined;
    let policyError: string | undefined;

    if (subscriptionWrite) {
      try {
        if (isStagedSubscription && isSubscriptionNew) {
          const request: CreateSubscriptionRequest = {
            name: subscriptionWrite.name,
            displayName: subscriptionWrite.displayName,
            description: subscriptionWrite.description,
            owner: subscriptionWrite.owner,
            modelRefs: subscriptionWrite.modelRefs,
            inferencePriority: subscriptionWrite.inferencePriority,
            createAuthPolicy: false,
          };
          await createSubscription()(apiOptions, request);
        } else {
          const request: UpdateSubscriptionRequest = {
            displayName: selectedSubscription.displayName,
            description: selectedSubscription.description,
            owner: subscriptionWrite.owner,
            modelRefs: subscriptionWrite.modelRefs,
            inferencePriority: selectedSubscription.inferencePriority,
            resourceVersion: selectedSubscription.resourceVersion,
          };
          await updateSubscription()(apiOptions, selectedSubscription.name, request);
        }
        subscriptionSucceeded = true;
      } catch (error) {
        subscriptionError = getErrorMessage(error, 'Unable to update subscription');
      }
    }

    if (subscriptionSucceeded && policyWrite) {
      try {
        if (isStagedPolicy && isPolicyNew) {
          const request: CreatePolicyRequest = {
            name: policyWrite.name,
            displayName: policyWrite.displayName,
            description: policyWrite.description,
            modelRefs: policyWrite.modelRefs,
            subjects: policyWrite.subjects,
          };
          await createAuthPolicy()(apiOptions, request);
        } else {
          const request: UpdatePolicyRequest = {
            displayName: selectedPolicy.displayName,
            description: selectedPolicy.description,
            modelRefs: policyWrite.modelRefs,
            subjects: policyWrite.subjects,
            meteringMetadata: selectedPolicy.meteringMetadata,
          };
          await updateAuthPolicy(selectedPolicy.name)(apiOptions, request);
        }
        policySucceeded = true;
      } catch (error) {
        policyError = getErrorMessage(error, 'Unable to update authorization policy');
      }
    }

    if (subscriptionSucceeded || policySucceeded) {
      refresh();
    }

    setApplyResult({
      status:
        subscriptionSucceeded && policySucceeded
          ? 'success'
          : subscriptionSucceeded || policySucceeded
            ? 'partial'
            : 'error',
      subscriptionError,
      policyError,
    });
    setIsSubmitting(false);
  };

  const subscriptionWriteSummary =
    isStagedSubscription && isSubscriptionNew
      ? `Create ${subscriptionWrite?.name} for ${selectedGroup} with ${subscriptionWrite?.modelRefs.length ?? 0} model${subscriptionWrite?.modelRefs.length === 1 ? '' : 's'}`
      : `Update ${selectedSubscription?.name} to include ${selectedGroup} and any missing selected models`;
  const policyWriteSummary =
    isStagedPolicy && isPolicyNew
      ? `Create ${policyWrite?.name} for ${selectedGroup} with ${policyWrite?.modelRefs.length ?? 0} model${policyWrite?.modelRefs.length === 1 ? '' : 's'}`
      : `Update ${selectedPolicy?.name} to include ${selectedGroup} and any missing selected models`;

  return (
    <>
      {children}
      <CreateSubscriptionTearsheet
        isOpen={isCreateSubscriptionOpen}
        onClose={() => setIsCreateSubscriptionOpen(false)}
        onConfirm={(subscription) => {
          setStagedSubscriptions((current) => [
            ...current.filter((item) => item.name !== subscription.name),
            subscription,
          ]);
          setSelectedSubscriptionName(subscription.name);
          setIsCreateSubscriptionOpen(false);
        }}
        subscriptionToEdit={subscriptionToEdit}
        preSelectedGroups={selectedGroup ? [selectedGroup] : []}
        preSelectedModels={selectedModels}
      />
      <CreateAuthPolicyTearsheet
        isOpen={isCreateAuthPolicyOpen}
        onClose={() => setIsCreateAuthPolicyOpen(false)}
        onConfirm={(policy) => {
          setStagedPolicies((current) => [
            ...current.filter((item) => item.name !== policy.name),
            policy,
          ]);
          setSelectedPolicyName(policy.name);
          setIsCreateAuthPolicyOpen(false);
        }}
        policyToEdit={policyToEdit}
        preSelectedGroups={selectedGroup ? [selectedGroup] : []}
        preSelectedModels={selectedModels}
      />
      <Tearsheet
        isOpen
        onEscapePress={onClose}
        id="manage-group-access-tearsheet-modal"
        aria-labelledby="manage-group-access-wizard-title"
        data-testid="manage-group-access-tearsheet"
      >
        <Wizard
          className={styles.wizard}
          onClose={onClose}
          header={
            <WizardHeader
              title="Manage group access"
              description="Grant a group access to models by updating a subscription and authorization policy."
              titleId="manage-group-access-wizard-title"
              onClose={onClose}
              closeButtonAriaLabel="Close manage group access wizard"
            />
          }
          footer={
            <WizardFooter
              onClose={onClose}
              onSubmit={() => void handleApply()}
              isSubmitting={isSubmitting}
              isCompleted={applyResult?.status === 'success' || applyResult?.status === 'partial'}
              disabledSteps={disabledSteps}
            />
          }
        >
          <WizardStep name="Group" id="group">
            <Stack hasGutter>
              <StepIntro title="Choose the group">
                Start with the team or group that needs model access. The table shows its current
                access to every registered model.
              </StepIntro>
              <StackItem>
                <GroupSelectionTable
                  groups={groupAccessRows}
                  selectedGroup={selectedGroup}
                  statusLabels={statusLabel}
                  onSelect={(group) => {
                    setSelectedGroup(group);
                    setSelectedModels([]);
                  }}
                />
              </StackItem>
            </Stack>
          </WizardStep>
          <WizardStep name="Models" id="models">
            <Stack hasGutter>
              <StepIntro title="Choose models">
                Select the models this group should be able to call. Existing model rate limits are
                preserved when a model is already in the selected subscription.
              </StepIntro>
              <StackItem>
                <ModelSelectionTable
                  models={modelSelectionRows}
                  statusLabels={statusLabel}
                  onToggle={(model, selected) =>
                    setSelectedModels((current) =>
                      selected
                        ? [...current, model]
                        : current.filter(
                            (item) =>
                              modelKey(item.namespace, item.name) !==
                              modelKey(model.namespace, model.name),
                          ),
                    )
                  }
                />
              </StackItem>
            </Stack>
          </WizardStep>
          <WizardStep name="Subscription" id="subscription">
            <Stack hasGutter>
              <StepIntro title="Choose the subscription">
                A subscription entitles the group to use the selected models and sets their rate
                limits.
              </StepIntro>
              <StackItem>
                <SubscriptionSelectionTable
                  subscriptions={allSubscriptions}
                  selectedName={selectedSubscriptionName}
                  stagedNames={stagedSubscriptionNames}
                  targetGroup={selectedGroup}
                  targetModelKeys={selectedModelKeys}
                  onEdit={(name) => {
                    const subscription = allSubscriptions.find((item) => item.name === name);
                    setSubscriptionToEdit(subscription);
                    setIsCreateSubscriptionOpen(true);
                  }}
                  onCreate={() => {
                    setSubscriptionToEdit(undefined);
                    setIsCreateSubscriptionOpen(true);
                  }}
                />
              </StackItem>
              {!isSubscriptionNew && selectedSubscription && (
                <Alert variant="warning" isInline title="This subscription is shared">
                  Adding {selectedGroup} affects every model already in{' '}
                  {selectedSubscription.displayName ?? selectedSubscription.name}.
                </Alert>
              )}
            </Stack>
          </WizardStep>
          <WizardStep name="Authorization" id="authorization">
            <Stack hasGutter>
              <StepIntro title="Choose the authorization policy">
                An authorization policy allows the subscribed group to call the selected models.
              </StepIntro>
              <StackItem>
                <AuthPolicySelectionTable
                  policies={allPolicies}
                  selectedName={selectedPolicyName}
                  stagedNames={stagedPolicyNames}
                  targetGroup={selectedGroup}
                  targetModelKeys={selectedModelKeys}
                  onEdit={(name) => {
                    const policy = allPolicies.find((item) => item.name === name);
                    setPolicyToEdit(policy);
                    setIsCreateAuthPolicyOpen(true);
                  }}
                  onCreate={() => {
                    setPolicyToEdit(undefined);
                    setIsCreateAuthPolicyOpen(true);
                  }}
                />
              </StackItem>
              {!isPolicyNew && selectedPolicy && (
                <Alert variant="warning" isInline title="This authorization policy is shared">
                  Adding {selectedGroup} affects every model already authorized by{' '}
                  {selectedPolicy.displayName ?? selectedPolicy.name}.
                </Alert>
              )}
            </Stack>
          </WizardStep>
          <WizardStep name="Review" id="review">
            <Stack hasGutter>
              <StepIntro title="Review group access">
                The subscription is written before the authorization policy. A group can call a
                model only after both writes succeed.
              </StepIntro>
              {applyResult?.status === 'success' && (
                <Alert variant="success" isInline title="Group access applied">
                  Refresh the governance overview to see the updated effective access.
                </Alert>
              )}
              {applyResult?.status === 'partial' && (
                <Alert variant="warning" isInline title="Changes were partially applied">
                  {applyResult.subscriptionError && <p>{applyResult.subscriptionError}</p>}
                  {applyResult.policyError && <p>{applyResult.policyError}</p>}
                </Alert>
              )}
              {applyResult?.status === 'error' && (
                <Alert variant="danger" isInline title="Group access changes failed">
                  {applyResult.subscriptionError && <p>{applyResult.subscriptionError}</p>}
                  {applyResult.policyError && <p>{applyResult.policyError}</p>}
                  <p>Resolve the errors and select Grant access to retry.</p>
                </Alert>
              )}
              <StackItem>
                <DescriptionList isHorizontal columnModifier={{ default: '2Col' }}>
                  <DescriptionListGroup>
                    <DescriptionListTerm>Group</DescriptionListTerm>
                    <DescriptionListDescription>{selectedGroup}</DescriptionListDescription>
                  </DescriptionListGroup>
                  <DescriptionListGroup>
                    <DescriptionListTerm>Models</DescriptionListTerm>
                    <DescriptionListDescription>
                      {selectedModels.map((model) => model.displayName ?? model.name).join(', ')}
                    </DescriptionListDescription>
                  </DescriptionListGroup>
                  <DescriptionListGroup>
                    <DescriptionListTerm>Subscription write</DescriptionListTerm>
                    <DescriptionListDescription>
                      {subscriptionWriteSummary}
                    </DescriptionListDescription>
                  </DescriptionListGroup>
                  <DescriptionListGroup>
                    <DescriptionListTerm>Authorization write</DescriptionListTerm>
                    <DescriptionListDescription>{policyWriteSummary}</DescriptionListDescription>
                  </DescriptionListGroup>
                </DescriptionList>
              </StackItem>
            </Stack>
          </WizardStep>
        </Wizard>
      </Tearsheet>
    </>
  );
};

export default ManageGroupAccessTearsheet;
