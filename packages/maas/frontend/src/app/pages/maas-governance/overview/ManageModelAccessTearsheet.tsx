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
  Flex,
  FlexItem,
  Form,
  FormGroup,
  Label,
  Stack,
  StackItem,
  Title,
  Wizard,
  WizardFooterWrapper,
  WizardHeader,
  WizardStep,
  useWizardContext,
} from '@patternfly/react-core';
import { Tearsheet } from '@patternfly/react-component-groups';
import { Table, Tbody, Td, Th, Thead, Tr } from '@patternfly/react-table';
import { APIOptions } from 'mod-arch-core';
import { MultiSelection, SelectionOptions } from '@odh-dashboard/ui-core/components/MultiSelection';
import { createAuthPolicy, updateAuthPolicy } from '~/app/api/auth-policies';
import { createSubscription, updateSubscription } from '~/app/api/subscriptions';
import { useMaaSGovernanceContext } from '~/app/context/MaaSGovernanceContext';
import type { CreatePolicyRequest, UpdatePolicyRequest } from '~/app/types/auth-policies';
import type {
  CreateSubscriptionRequest,
  MaaSAuthPolicy,
  MaaSSubscription,
  ModelOverviewItem,
  ModelRef,
  ModelSubscriptionRef,
  UpdateSubscriptionRequest,
} from '~/app/types/subscriptions';
import AuthPolicySelectionTable from './AuthPolicySelectionTable';
import SubscriptionSelectionTable from './SubscriptionSelectionTable';
import CreateAuthPolicyTearsheet from './CreateAuthPolicyTearsheet';
import CreateSubscriptionTearsheet from './CreateSubscriptionTearsheet';
import {
  buildModelAccessGroups,
  getPoliciesForModel,
  getSubscriptionsForModel,
  ModelAccessStatus,
} from './modelAccess';
import styles from './ManageAccessWizard.module.scss';

type ManageModelAccessTearsheetProps = {
  model: ModelOverviewItem;
  onClose: () => void;
  children: React.ReactNode;
};

type ApplyResult = {
  status: 'success' | 'partial' | 'error';
  noChanges?: boolean;
  subscriptionError?: string;
  policyError?: string;
};

const statusLabel: Record<ModelAccessStatus, string> = {
  effective: 'Can access',
  subscribed: 'Subscribed, not authorized',
  authorized: 'Authorized, not subscribed',
};

const statusColor: Record<ModelAccessStatus, 'green' | 'orange' | 'blue'> = {
  effective: 'green',
  subscribed: 'orange',
  authorized: 'blue',
};

const modelKey = (namespace: string, name: string): string => `${namespace}/${name}`;

const isModelRef = (ref: ModelSubscriptionRef | ModelRef, model: ModelOverviewItem): boolean =>
  modelKey(ref.namespace, ref.name) === modelKey(model.namespace, model.id);

const getErrorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

const ResourceNames: React.FC<{ names: string[]; emptyText: string }> = ({ names, emptyText }) =>
  names.length === 0 ? (
    <>{emptyText}</>
  ) : (
    <>
      {names.map((name, index) => (
        <React.Fragment key={name}>
          {index > 0 && ', '}
          {name}
        </React.Fragment>
      ))}
    </>
  );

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

const CurrentAccessTable: React.FC<{
  groups: ReturnType<typeof buildModelAccessGroups>;
}> = ({ groups }) => (
  <Table variant="compact" data-testid="model-access-groups-table">
    <Thead>
      <Tr>
        <Th>Group</Th>
        <Th>Subscription</Th>
        <Th>Authorization</Th>
        <Th>Current access</Th>
      </Tr>
    </Thead>
    <Tbody>
      {groups.length === 0 ? (
        <Tr data-testid="model-access-no-groups">
          <Td colSpan={4}>No groups are currently subscribed or authorized for this model.</Td>
        </Tr>
      ) : (
        groups.map((group) => (
          <Tr key={group.name} data-testid={`model-access-group-${group.name}`}>
            <Td dataLabel="Group">{group.name}</Td>
            <Td dataLabel="Subscription">
              <ResourceNames
                names={group.subscriptions.map((subscription) => subscription.name)}
                emptyText="None"
              />
            </Td>
            <Td dataLabel="Authorization">
              <ResourceNames names={group.policies.map((policy) => policy.name)} emptyText="None" />
            </Td>
            <Td dataLabel="Current access">
              <Label color={statusColor[group.status]}>{statusLabel[group.status]}</Label>
            </Td>
          </Tr>
        ))
      )}
    </Tbody>
  </Table>
);

const ReviewGroup: React.FC<{ group: string; currentStatus?: ModelAccessStatus }> = ({
  group,
  currentStatus,
}) => (
  <Flex
    key={group}
    justifyContent={{ default: 'justifyContentSpaceBetween' }}
    alignItems={{ default: 'alignItemsCenter' }}
  >
    <FlexItem>{group}</FlexItem>
    <FlexItem>
      {currentStatus === 'effective' ? 'Already has access' : 'Will be able to access this model'}
    </FlexItem>
  </Flex>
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
                data-testid="grant-model-access"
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

const ManageModelAccessTearsheet: React.FC<ManageModelAccessTearsheetProps> = ({
  model,
  onClose,
  children,
}) => {
  const { groups, subscriptions, policies, refresh } = useMaaSGovernanceContext();
  const modelSubscriptions = React.useMemo(
    () => getSubscriptionsForModel(subscriptions, model),
    [subscriptions, model],
  );
  const modelPolicies = React.useMemo(
    () => getPoliciesForModel(policies, model),
    [policies, model],
  );
  const currentAccessGroups = React.useMemo(
    () => buildModelAccessGroups(modelSubscriptions, modelPolicies),
    [modelSubscriptions, modelPolicies],
  );
  const currentAccessByGroup = React.useMemo(
    () => new Map(currentAccessGroups.map((group) => [group.name, group])),
    [currentAccessGroups],
  );

  const [selectedGroupNames, setSelectedGroupNames] = React.useState<string[]>([]);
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

  const allGroupNames = React.useMemo(() => {
    const names = new Set([...groups, ...currentAccessGroups.map((group) => group.name)]);
    return [...names].toSorted((a, b) => a.localeCompare(b));
  }, [groups, currentAccessGroups]);

  const audienceOptions = React.useMemo<SelectionOptions[]>(
    () =>
      allGroupNames.map((group) => ({
        id: group,
        name: group,
        selected: selectedGroupNames.includes(group),
        description: currentAccessByGroup.has(group)
          ? statusLabel[currentAccessByGroup.get(group)!.status]
          : 'No current access',
      })),
    [allGroupNames, selectedGroupNames, currentAccessByGroup],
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
  const selectedModelKeys = React.useMemo(
    () => new Set([modelKey(model.namespace, model.id)]),
    [model],
  );

  const predictedSubscription = selectedSubscription;
  const predictedPolicy = selectedPolicy;

  const hasSubscriptionWrite = !!predictedSubscription && isStagedSubscription;
  const hasPolicyWrite = !!predictedPolicy && isStagedPolicy;

  const hasWrites = hasSubscriptionWrite || hasPolicyWrite;
  const isSubscriptionStepValid = !!selectedSubscription;
  const isPolicyStepValid = !!selectedPolicy;
  const isReviewValid =
    selectedGroupNames.length > 0 && isSubscriptionStepValid && isPolicyStepValid;

  const disabledSteps = React.useMemo(() => {
    const disabled: string[] = [];
    if (selectedGroupNames.length === 0) {
      disabled.push('audience');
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
  }, [selectedGroupNames.length, isSubscriptionStepValid, isPolicyStepValid, isReviewValid]);

  const subscriptionWrite = hasSubscriptionWrite ? predictedSubscription : undefined;
  const policyWrite = hasPolicyWrite ? predictedPolicy : undefined;

  const handleApply = async () => {
    if (!hasWrites) {
      setApplyResult({ status: 'success', noChanges: true });
      return;
    }

    setIsSubmitting(true);
    setApplyResult(null);
    const apiOptions: APIOptions = {};
    let subscriptionSucceeded = !hasSubscriptionWrite;
    let policySucceeded = !hasPolicyWrite;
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
        } else if (selectedSubscription) {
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

    if (policyWrite) {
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
        } else if (selectedPolicy) {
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

    const anyWriteSucceeded = subscriptionSucceeded || policySucceeded;
    setApplyResult({
      status: anyWriteSucceeded
        ? subscriptionSucceeded && policySucceeded
          ? 'success'
          : 'partial'
        : 'error',
      subscriptionError,
      policyError,
    });
    setIsSubmitting(false);
  };

  const subscriptionWriteSummary = subscriptionWrite
    ? isStagedSubscription && isSubscriptionNew
      ? `Create ${subscriptionWrite.name} with this model, its rate limit, and the selected groups`
      : `Update ${subscriptionWrite.name} to include the selected groups${subscriptionWrite.modelRefs.some((ref) => isModelRef(ref, model)) ? '' : ' and this model'}`
    : 'No subscription change';

  const policyWriteSummary = policyWrite
    ? isStagedPolicy && isPolicyNew
      ? `Create ${policyWrite.name} with this model and the selected groups`
      : `Update ${policyWrite.name} to include the selected groups${policyWrite.modelRefs.some((ref) => isModelRef(ref, model)) ? '' : ' and this model'}`
    : 'No authorization policy change';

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
        preSelectedGroups={selectedGroupNames}
        preSelectedModels={[
          {
            name: model.id,
            namespace: model.namespace,
            displayName: model.modelDetails.displayName,
            modelRef: { kind: 'MaaSModelRef', name: model.id },
          },
        ]}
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
        preSelectedGroups={selectedGroupNames}
        preSelectedModels={[
          {
            name: model.id,
            namespace: model.namespace,
            displayName: model.modelDetails.displayName,
            modelRef: { kind: 'MaaSModelRef', name: model.id },
          },
        ]}
      />
      <Tearsheet
        isOpen
        onEscapePress={onClose}
        id="manage-model-access-tearsheet-modal"
        aria-labelledby="manage-model-access-wizard-title"
        data-testid="manage-model-access-tearsheet"
      >
        <Wizard
          className={styles.wizard}
          onClose={onClose}
          header={
            <WizardHeader
              title="Manage access and rate limits"
              description={`${model.modelDetails.displayName ?? model.id} · ${model.namespace}`}
              titleId="manage-model-access-wizard-title"
              onClose={onClose}
              closeButtonAriaLabel="Close manage access wizard"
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
          <WizardStep name="Current access" id="current-access">
            <Stack hasGutter>
              <StepIntro title="How model access works">
                A group needs both a subscription that includes the model and an authorization
                policy that allows the group to call it. Subscriptions also set token rate limits.
              </StepIntro>
              <StackItem>
                <CurrentAccessTable groups={currentAccessGroups} />
              </StackItem>
            </Stack>
          </WizardStep>
          <WizardStep name="Audience" id="audience">
            <Form>
              <StepIntro title="Choose who needs access">
                Select the groups to grant access to. Groups that already have access are
                identified, but can still be selected if you also need to change their rate limits.
              </StepIntro>
              <FormGroup label="Groups" isRequired>
                <MultiSelection
                  value={audienceOptions}
                  setValue={(selection) =>
                    setSelectedGroupNames(
                      selection.filter((group) => group.selected).map((group) => String(group.id)),
                    )
                  }
                  ariaLabel="Select groups"
                  placeholder="Select groups"
                  toggleTestId="model-audience-groups"
                  hasCheckbox
                />
              </FormGroup>
            </Form>
          </WizardStep>
          <WizardStep name="Subscription" id="subscription">
            <Stack hasGutter>
              <StepIntro title="Choose the subscription">
                A subscription entitles groups to use the model and sets its token rate limit. You
                can reuse an existing subscription or create one for this workflow.
              </StepIntro>
              <StackItem>
                <SubscriptionSelectionTable
                  subscriptions={allSubscriptions}
                  selectedName={selectedSubscriptionName}
                  stagedNames={stagedSubscriptionNames}
                  targetModelKeys={selectedModelKeys}
                  targetGroups={selectedGroupNames}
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
                  Adding groups or this model affects everyone who uses{' '}
                  {selectedSubscription.displayName ?? selectedSubscription.name}. It currently
                  includes {selectedSubscription.modelRefs.length} model
                  {selectedSubscription.modelRefs.length === 1 ? '' : 's'} and{' '}
                  {selectedSubscription.owner.groups.length} group
                  {selectedSubscription.owner.groups.length === 1 ? '' : 's'}.
                </Alert>
              )}
            </Stack>
          </WizardStep>
          <WizardStep name="Authorization" id="authorization">
            <Stack hasGutter>
              <StepIntro title="Choose the authorization policy">
                An authorization policy allows subscribed groups to call the model. Authorization is
                additive: adding a group does not remove any group already on the policy.
              </StepIntro>
              <StackItem>
                <AuthPolicySelectionTable
                  policies={allPolicies}
                  selectedName={selectedPolicyName}
                  stagedNames={stagedPolicyNames}
                  targetModelKeys={selectedModelKeys}
                  targetGroups={selectedGroupNames}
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
                  Adding groups or this model affects everyone authorized by{' '}
                  {selectedPolicy.displayName ?? selectedPolicy.name}. It currently includes{' '}
                  {selectedPolicy.modelRefs.length} model
                  {selectedPolicy.modelRefs.length === 1 ? '' : 's'} and{' '}
                  {selectedPolicy.subjects.groups?.length ?? 0} group
                  {(selectedPolicy.subjects.groups?.length ?? 0) === 1 ? '' : 's'}.
                </Alert>
              )}
            </Stack>
          </WizardStep>
          <WizardStep name="Review" id="review" isDisabled={!isReviewValid}>
            <Stack hasGutter>
              <StepIntro title="Review the access changes">
                MaaS writes the subscription and authorization policy separately so you can see
                exactly which Kubernetes resources will change.
              </StepIntro>
              {applyResult?.status === 'success' && (
                <Alert
                  variant={applyResult.noChanges ? 'info' : 'success'}
                  isInline
                  title={applyResult.noChanges ? 'No changes required' : 'Access changes applied'}
                >
                  {applyResult.noChanges
                    ? 'The selected groups and resources already provide the intended access.'
                    : 'Refresh the governance overview to see the updated effective access.'}
                </Alert>
              )}
              {applyResult?.status === 'partial' && (
                <Alert variant="warning" isInline title="Changes were partially applied">
                  {applyResult.subscriptionError && <p>{applyResult.subscriptionError}</p>}
                  {applyResult.policyError && <p>{applyResult.policyError}</p>}
                  <p>
                    A group can call the model only after both the subscription and authorization
                    policy succeed. You can close this wizard and retry after resolving the error.
                  </p>
                </Alert>
              )}
              {applyResult?.status === 'error' && (
                <Alert variant="danger" isInline title="Access changes failed">
                  {applyResult.subscriptionError && <p>{applyResult.subscriptionError}</p>}
                  {applyResult.policyError && <p>{applyResult.policyError}</p>}
                  <p>Resolve the errors and select Grant access to retry the writes.</p>
                </Alert>
              )}
              <StackItem>
                <DescriptionList isHorizontal columnModifier={{ default: '2Col' }}>
                  <DescriptionListGroup>
                    <DescriptionListTerm>Model</DescriptionListTerm>
                    <DescriptionListDescription>
                      {model.modelDetails.displayName ?? model.id}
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
              <StackItem>
                <Title headingLevel="h3">Predicted access</Title>
                <Stack className="pf-v6-u-mt-sm">
                  {selectedGroupNames.map((group) => (
                    <ReviewGroup
                      key={group}
                      group={group}
                      currentStatus={currentAccessByGroup.get(group)?.status}
                    />
                  ))}
                </Stack>
              </StackItem>
            </Stack>
          </WizardStep>
        </Wizard>
      </Tearsheet>
    </>
  );
};

export default ManageModelAccessTearsheet;
