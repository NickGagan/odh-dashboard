import type {
  MaaSAuthPolicy,
  MaaSSubscription,
  ModelOverviewItem,
} from '~/app/types/subscriptions';

export type ModelAccessStatus = 'effective' | 'subscribed' | 'authorized';

export type ModelAccessGroup = {
  name: string;
  status: ModelAccessStatus;
  subscriptions: MaaSSubscription[];
  policies: MaaSAuthPolicy[];
};

const modelKey = (namespace: string, name: string): string => `${namespace}/${name}`;

const resourceIncludesModel = <T extends { modelRefs: Array<{ name: string; namespace: string }> }>(
  resource: T,
  model: Pick<ModelOverviewItem, 'id' | 'namespace'>,
): boolean =>
  resource.modelRefs.some(
    (ref) => modelKey(ref.namespace, ref.name) === modelKey(model.namespace, model.id),
  );

export const getSubscriptionsForModel = (
  subscriptions: MaaSSubscription[],
  model: Pick<ModelOverviewItem, 'id' | 'namespace'>,
): MaaSSubscription[] =>
  subscriptions.filter((subscription) => resourceIncludesModel(subscription, model));

export const getPoliciesForModel = (
  policies: MaaSAuthPolicy[],
  model: Pick<ModelOverviewItem, 'id' | 'namespace'>,
): MaaSAuthPolicy[] => policies.filter((policy) => resourceIncludesModel(policy, model));

export const buildModelAccessGroups = (
  subscriptions: MaaSSubscription[],
  policies: MaaSAuthPolicy[],
): ModelAccessGroup[] => {
  const groups = new Map<string, ModelAccessGroup>();

  const addGroup = (name: string) => {
    let group = groups.get(name);
    if (!group) {
      group = { name, status: 'authorized', subscriptions: [], policies: [] };
      groups.set(name, group);
    }
    return group;
  };

  for (const subscription of subscriptions) {
    for (const group of subscription.owner.groups) {
      addGroup(group.name).subscriptions.push(subscription);
    }
  }

  for (const policy of policies) {
    for (const group of policy.subjects.groups ?? []) {
      addGroup(group.name).policies.push(policy);
    }
  }

  return Array.from(groups.values())
    .map((group) => {
      const status: ModelAccessStatus =
        group.subscriptions.length > 0 && group.policies.length > 0
          ? 'effective'
          : group.subscriptions.length > 0
            ? 'subscribed'
            : 'authorized';
      return { ...group, status };
    })
    .toSorted((a, b) => a.name.localeCompare(b.name));
};

export const getSubscriptionRateLimits = (
  subscription: MaaSSubscription,
  model: Pick<ModelOverviewItem, 'id' | 'namespace'>,
): MaaSSubscription['modelRefs'][number]['tokenRateLimits'] =>
  subscription.modelRefs.find(
    (ref) => modelKey(ref.namespace, ref.name) === modelKey(model.namespace, model.id),
  )?.tokenRateLimits ?? [];
