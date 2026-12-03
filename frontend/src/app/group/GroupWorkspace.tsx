'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import {
  ArrowLeftRight,
  CheckCircle2,
  Copy,
  Pencil,
  Plus,
  Receipt,
  Share2,
  Trash2,
  UserPlus,
} from 'lucide-react';

import { Avatar, Money, Sheet, formatMoney as formatMoneyValue } from '../components/ui';
import { FeedbackMessage, useFeedback } from '../components/useFeedback';
import { useLanguage } from '../i18n/LanguageProvider';
import type { Language, TranslationKey } from '../i18n/translations';
import { apiUrl } from '../lib/api';
import { groupHref, inviteLink } from '../lib/routes';

const isNative = Capacitor.isNativePlatform();

// Copy text, using the native clipboard inside the phone apps.
const copyText = (text: string) =>
  isNative
    ? Clipboard.write({ string: text })
    : navigator.clipboard.writeText(text);

type User = {
  id: number;
  name: string;
};

type Group = {
  id: number;
  name: string;
  created_by: number;
  categories_enabled: boolean;
  invite_code: string;
};

type SplitType = 'equal' | 'percentage' | 'exact';

type ExpenseParticipant = {
  user_id: number;
  user_name?: string;
  share_amount: number;
};

type Expense = {
  id: number;
  group_id: number;
  paid_by: number;
  amount: number;
  description: string;
  category: string;
  split_type: SplitType;
  participants: ExpenseParticipant[];
};

type Balance = {
  from_user_id: number;
  from_user_name: string;
  to_user_id: number;
  to_user_name: string;
  amount: number;
};

type Settlement = {
  id: number;
  from_user_id: number;
  from_user_name: string;
  to_user_id: number;
  to_user_name: string;
  amount: number;
};

type ActivityMetadata = {
  expense_description?: string;
  amount?: number;
  other_user_name?: string;
  member_name?: string;
  group_name?: string;
  categories_enabled?: boolean;
};

type Activity = {
  id: number;
  action_type: string;
  actor_name: string;
  description: string;
  metadata: ActivityMetadata;
  created_at: string;
};

type ConfirmAction =
  | { type: 'delete-member'; userId: number; message: string }
  | { type: 'delete-expense'; expenseId: number; message: string }
  | { type: 'delete-group'; message: string };

type SettlementMode = 'full' | 'partial';
type GroupSection =
  | 'overview'
  | 'expenses'
  | 'settlements'
  | 'members'
  | 'analytics'
  | 'settings';

type Props = {
  section: GroupSection;
};

const expenseCategories = [
  { value: 'Food', labelKey: 'food' },
  { value: 'Transport', labelKey: 'transport' },
  { value: 'Rent', labelKey: 'rent' },
  { value: 'Entertainment', labelKey: 'entertainment' },
  { value: 'Shopping', labelKey: 'shopping' },
  { value: 'Other', labelKey: 'other' },
] satisfies { value: string; labelKey: TranslationKey }[];

export default function GroupWorkspace({ section }: Props) {
  const { t, language } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();
  const groupId = searchParams.get('id') ?? '';

  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<User[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);

  const [memberName, setMemberName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [category, setCategory] = useState('Other');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [splitValues, setSplitValues] = useState<Record<number, string>>({});
  // Expense editing
  const [editingExpenseId, setEditingExpenseId] = useState<number | null>(null);
  const [editDescription, setEditDescription] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editPaidBy, setEditPaidBy] = useState('');
  const [editCategory, setEditCategory] = useState('Other');
  const [editSplitType, setEditSplitType] = useState<SplitType>('equal');
  const [editSplitValues, setEditSplitValues] = useState<
    Record<number, string>
  >({});

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null
  );
  const [settlementBalance, setSettlementBalance] = useState<Balance | null>(
    null
  );
  const [settlementMode, setSettlementMode] =
    useState<SettlementMode>('full');
  const [partialSettlementAmount, setPartialSettlementAmount] = useState('');
  const [categoriesEnabled, setCategoriesEnabled] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [addingExpense, setAddingExpense] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [confirmingAction, setConfirmingAction] = useState(false);
  const [recordingSettlement, setRecordingSettlement] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const memberFeedback = useFeedback();
  const expenseFormFeedback = useFeedback();
  const expenseListFeedback = useFeedback();
  const settlementFeedback = useFeedback();
  const settingsFeedback = useFeedback();
  const inviteFeedback = useFeedback();
  const pageFeedback = useFeedback();
  const showPageError = pageFeedback.showError;

  const splitTypeLabels: Record<SplitType, string> = {
    equal: t('equal'),
    percentage: t('percentage'),
    exact: t('exact'),
  };

  const getCategoryLabel = (value: string) =>
    t(
      expenseCategories.find((expenseCategory) => expenseCategory.value === value)
        ?.labelKey || 'other'
    );

  const formatMoney = formatMoneyValue;

  const localeByLanguage: Record<Language, string> = {
    en: 'en-US',
    ru: 'ru-RU',
    kz: 'kk-KZ',
  };

  const formatActivityDate = (value: string) => {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const startOfActivityDay = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );
    const dayDifference =
      (startOfToday.getTime() - startOfActivityDay.getTime()) /
      (1000 * 60 * 60 * 24);
    const time = date.toLocaleTimeString(localeByLanguage[language], {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (dayDifference === 0) {
      return `${t('today')}, ${time}`;
    }

    if (dayDifference === 1) {
      return `${t('yesterday')}, ${time}`;
    }

    return date.toLocaleDateString(localeByLanguage[language], {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatActivityText = (activity: Activity) => {
    const metadata = activity.metadata || {};
    const memberName = metadata.member_name || activity.actor_name;
    const expenseDescription =
      metadata.expense_description || activity.description;
    const amount = Number(metadata.amount || 0);

    switch (activity.action_type) {
      case 'group_created':
        return `${activity.actor_name} ${t('activityCreatedGroup')}`;
      case 'member_added':
        return `${memberName} ${t('activityMemberAdded')}`;
      case 'member_removed':
        return `${memberName} ${t('activityMemberRemoved')}`;
      case 'member_joined':
        return `${activity.actor_name} ${t('activityMemberJoined')}`;
      case 'expense_added':
        return `${activity.actor_name} ${t('activityExpenseAdded')} "${expenseDescription}"`;
      case 'expense_updated':
        return `${activity.actor_name} ${t('activityExpenseUpdated')} "${expenseDescription}"`;
      case 'expense_deleted':
        return `${activity.actor_name} ${t('activityExpenseDeleted')} "${expenseDescription}"`;
      case 'settlement_created':
        return `${activity.actor_name} ${t('activitySettlementCreated')} ${formatMoney(amount)} ₸ ${t('activityWith')} ${metadata.other_user_name || ''}`;
      case 'settings_updated':
        return t('activitySettingsUpdated');
      default:
        return activity.description;
    }
  };

  const getMemberName = (userId: number) => {
    const member = members.find((currentMember) => currentMember.id === userId);
    return member ? member.name : `User #${userId}`;
  };

  const totalSpent = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const totalOutstanding = balances.reduce(
    (sum, balance) => sum + balance.amount,
    0
  );
  const totalSettled = settlements.reduce(
    (sum, settlement) => sum + settlement.amount,
    0
  );
  const recentExpenses = expenses.slice(-3).reverse();
  const recentSettlements = settlements.slice(0, 3);

  const resetSplitValues = () => {
    setSplitValues({});
  };

  const resetEditSplitValues = () => {
    setEditSplitValues({});
  };

  const buildParticipantsPayload = (
    currentSplitType: SplitType,
    values: Record<number, string>
  ) => {
    if (currentSplitType === 'equal') {
      return members.map((member) => member.id);
    }

    return members.map((member) => ({
      user_id: member.id,
      ...(currentSplitType === 'exact'
        ? { amount: Number(values[member.id] || 0) }
        : { percentage: Number(values[member.id] || 0) }),
    }));
  };

  const validateSplit = (
    currentAmount: string,
    currentSplitType: SplitType,
    values: Record<number, string>,
    showError: (message: string) => void
  ) => {
    if (currentSplitType === 'equal') return true;

    const total = members.reduce(
      (sum, member) => sum + Number(values[member.id] || 0),
      0
    );

    if (
      currentSplitType === 'percentage' &&
      Math.round(total * 100) / 100 !== 100
    ) {
      showError(t('percentagesMustAddTo100'));
      return false;
    }

    if (
      currentSplitType === 'exact' &&
      Math.round(total * 100) / 100 !==
        Math.round(Number(currentAmount) * 100) / 100
    ) {
      showError(t('exactSplitMustMatchAmount'));
      return false;
    }

    return true;
  };

  // Fetch members of current group
  const fetchMembers = async () => {
    const res = await fetch(apiUrl(`/groups/${groupId}/members`));
    const data = await res.json();
    setMembers(data);
  };

  // Fetch expenses and filter by current group
  const fetchExpenses = async () => {
    const res = await fetch(apiUrl('/expenses'));
    const data = await res.json();

    setExpenses(
      data.filter((expense: Expense) => expense.group_id === Number(groupId))
    );
  };

  // Fetch balances from backend
  const fetchBalances = async () => {
    const res = await fetch(apiUrl(`/groups/${groupId}/balances`));
    const data = await res.json();
    setBalances(data);
  };

  // Fetch settlement history for current group
  const fetchSettlements = async () => {
    const res = await fetch(
      apiUrl(`/groups/${groupId}/settlements`)
    );
    const data = await res.json();
    setSettlements(data);
  };

  // Fetch recent activity for current group
  const fetchActivities = async () => {
    const res = await fetch(apiUrl(`/groups/${groupId}/activities?limit=10`));
    const data = await res.json();
    setActivities(data);
  };

  // Add new member
  const addMember = async () => {
    const cleanName = memberName.trim();

    if (cleanName.length === 0) {
      memberFeedback.showError(t('memberNameCannotBeEmpty'));
      return;
    }

    setAddingMember(true);

    try {
      const userRes = await fetch(
        apiUrl(`/users?name=${encodeURIComponent(cleanName)}`),
        { method: 'POST' }
      );

      const newUser = await userRes.json();

      const memberRes = await fetch(
        apiUrl(`/groups/${groupId}/members/${newUser.id}`),
        { method: 'POST' }
      );

      const memberData = await memberRes.json();

      if (memberData.error || memberData.detail) {
        memberFeedback.showError(
          memberData.error === 'This member is already in the group'
            ? t('memberAlreadyExists')
            : memberData.error || memberData.detail
        );
        return;
      }

      setMemberName('');
      memberFeedback.showSuccess(t('memberAdded'));
      fetchMembers();
      fetchBalances();
      fetchActivities();
    } catch {
      memberFeedback.showError(t('apiRequestFailed'));
    } finally {
      setAddingMember(false);
    }
  };

  // Delete member
  const deleteMember = async (userId: number) => {
    try {
      const res = await fetch(
        apiUrl(`/groups/${groupId}/members/${userId}`),
        { method: 'DELETE' }
      );

      const data = await res.json();

      if (data.error || data.detail) {
        memberFeedback.showError(data.error || data.detail);
        return;
      }

      memberFeedback.showSuccess(t('memberRemoved'));
      fetchMembers();
      fetchExpenses();
      fetchBalances();
      fetchActivities();
    } catch {
      memberFeedback.showError(t('apiRequestFailed'));
    }
  };

  // Add expense
  const addExpense = async () => {
    if (description.trim().length === 0) {
      expenseFormFeedback.showError(t('descriptionCannotBeEmpty'));
      return;
    }

    if (!amount || Number(amount) <= 0) {
      expenseFormFeedback.showError(t('amountMustBeGreaterThanZero'));
      return;
    }

    if (!paidBy) {
      expenseFormFeedback.showError(t('pleaseSelectWhoPaid'));
      return;
    }

    if (members.length === 0) {
      expenseFormFeedback.showError(t('addMembersFirst'));
      return;
    }

    if (
      !validateSplit(
        amount,
        splitType,
        splitValues,
        expenseFormFeedback.showError
      )
    ) {
      return;
    }

    setAddingExpense(true);

    try {
      const response = await fetch(apiUrl('/expenses'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          group_id: Number(groupId),
          paid_by: Number(paidBy),
          amount: Number(amount),
          description,
          category,
          split_type: splitType,
          participants: buildParticipantsPayload(splitType, splitValues),
        }),
      });

      const newExpense = await response.json();

      if (newExpense.detail || newExpense.error) {
        expenseFormFeedback.showError(newExpense.detail || newExpense.error);
        return;
      }

      setExpenses([...expenses, newExpense]);
      setDescription('');
      setAmount('');
      setPaidBy('');
      setCategory('Other');
      setSplitType('equal');
      resetSplitValues();
      expenseFormFeedback.showSuccess(t('expenseSaved'));
      fetchBalances();
      fetchActivities();
    } catch {
      expenseFormFeedback.showError(t('apiRequestFailed'));
    } finally {
      setAddingExpense(false);
    }
  };

  // Delete expense
  const deleteExpense = async (expenseId: number) => {
    try {
      await fetch(apiUrl(`/expenses/${expenseId}`), {
        method: 'DELETE',
      });

      setExpenses(expenses.filter((expense) => expense.id !== expenseId));
      expenseListFeedback.showSuccess(t('expenseDeleted'));
      fetchBalances();
      fetchActivities();
    } catch {
      expenseListFeedback.showError(t('apiRequestFailed'));
    }
  };

  const startEditingExpense = (expense: Expense) => {
    setEditingExpenseId(expense.id);
    setEditDescription(expense.description);
    setEditAmount(expense.amount.toString());
    setEditPaidBy(expense.paid_by.toString());
    setEditCategory(expense.category || 'Other');
    setEditSplitType(expense.split_type || 'equal');
    setEditSplitValues(
      expense.participants.reduce<Record<number, string>>(
        (values, participant) => {
          values[participant.user_id] =
            expense.split_type === 'percentage'
              ? ((participant.share_amount / expense.amount) * 100).toFixed(2)
              : participant.share_amount.toString();
          return values;
        },
        {}
      )
    );
  };

  const cancelExpenseEdit = () => {
    setEditingExpenseId(null);
    resetEditSplitValues();
  };

  const saveExpenseEdit = async () => {
    if (editingExpenseId === null) return;

    if (editDescription.trim().length === 0) {
      expenseListFeedback.showError(t('descriptionCannotBeEmpty'));
      return;
    }

    if (!editAmount || Number(editAmount) <= 0) {
      expenseListFeedback.showError(t('amountMustBeGreaterThanZero'));
      return;
    }

    if (!editPaidBy) {
      expenseListFeedback.showError(t('pleaseSelectWhoPaid'));
      return;
    }

    if (
      !validateSplit(
        editAmount,
        editSplitType,
        editSplitValues,
        expenseListFeedback.showError
      )
    ) {
      return;
    }

    setSavingExpense(true);

    try {
      const response = await fetch(
        apiUrl(`/expenses/${editingExpenseId}`),
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            description: editDescription,
            amount: Number(editAmount),
            paid_by: Number(editPaidBy),
            category: editCategory,
            split_type: editSplitType,
            participants: buildParticipantsPayload(
              editSplitType,
              editSplitValues
            ),
          }),
        }
      );

      const updatedExpense = await response.json();

      if (updatedExpense.detail || updatedExpense.error) {
        expenseListFeedback.showError(
          updatedExpense.detail || updatedExpense.error
        );
        return;
      }

      setEditingExpenseId(null);
      resetEditSplitValues();
      expenseListFeedback.showSuccess(t('expenseUpdated'));

      fetchExpenses();
      fetchBalances();
      fetchActivities();
    } catch {
      expenseListFeedback.showError(t('apiRequestFailed'));
    } finally {
      setSavingExpense(false);
    }
  };

  // Delete group and return home
  const deleteGroup = async () => {
    try {
      await fetch(apiUrl(`/groups/${groupId}`), {
        method: 'DELETE',
      });

      router.push('/');
    } catch {
      settingsFeedback.showError(t('apiRequestFailed'));
    }
  };

  const saveGroupSettings = async () => {
    setSavingSettings(true);

    try {
      const response = await fetch(
        apiUrl(`/groups/${groupId}/settings`),
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            categories_enabled: categoriesEnabled,
          }),
        }
      );

      const updatedGroup = await response.json();

      if (updatedGroup.error || updatedGroup.detail) {
        settingsFeedback.showError(updatedGroup.error || updatedGroup.detail);
        return;
      }

      setGroup(updatedGroup);
      setCategoriesEnabled(updatedGroup.categories_enabled);
      settingsFeedback.showSuccess(t('settingsSaved'));
      fetchActivities();
    } catch {
      settingsFeedback.showError(t('apiRequestFailed'));
    } finally {
      setSavingSettings(false);
    }
  };

  const copyInviteCode = async () => {
    if (!group?.invite_code) return;

    try {
      await copyText(group.invite_code);
      inviteFeedback.showSuccess(t('inviteCodeCopied'));
    } catch {
      inviteFeedback.showError(t('apiRequestFailed'));
    }
  };

  const copyInviteLink = async () => {
    if (!group?.invite_code) return;

    const link = inviteLink(group.invite_code);

    try {
      // In the phone apps, open the system share sheet (WhatsApp, Telegram...).
      if (isNative) {
        // Closing the share sheet without sharing rejects; that's not an error.
        await Share.share({ title: group.name, url: link }).catch(() => {});
        return;
      }

      await copyText(link);
      inviteFeedback.showSuccess(t('inviteLinkCopied'));
    } catch {
      inviteFeedback.showError(t('apiRequestFailed'));
    }
  };

  // Settle debt
  const openSettlementModal = (balance: Balance) => {
    settlementFeedback.clearFeedback();
    setSettlementBalance(balance);
    setSettlementMode('full');
    setPartialSettlementAmount('');
  };

  const closeSettlementModal = () => {
    settlementFeedback.clearFeedback();
    setSettlementBalance(null);
    setSettlementMode('full');
    setPartialSettlementAmount('');
  };

  const settleBalance = async () => {
    if (!settlementBalance) return;

    const settlementAmount =
      settlementMode === 'full'
        ? settlementBalance.amount
        : Number(partialSettlementAmount);

    if (settlementAmount <= 0) {
      settlementFeedback.showError(t('amountMustBeGreaterThanZero'));
      return;
    }

    if (settlementAmount > settlementBalance.amount) {
      settlementFeedback.showError(t('partialAmountTooHigh'));
      return;
    }

    setRecordingSettlement(true);

    try {
      const response = await fetch(apiUrl('/settlements'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          group_id: Number(groupId),
          from_user: settlementBalance.from_user_id,
          to_user: settlementBalance.to_user_id,
          amount: settlementAmount,
        }),
      });

      const settlementData = await response.json();

      if (settlementData.detail || settlementData.error) {
        settlementFeedback.showError(
          settlementData.detail || settlementData.error
        );
        return;
      }

      closeSettlementModal();
      settlementFeedback.showSuccess(t('settlementRecorded'));
      fetchBalances();
      fetchSettlements();
      fetchActivities();
    } catch {
      settlementFeedback.showError(t('apiRequestFailed'));
    } finally {
      setRecordingSettlement(false);
    }
  };

  // Run selected confirmation action
  const handleConfirm = async () => {
    if (!confirmAction) return;

    setConfirmingAction(true);

    try {
      if (confirmAction.type === 'delete-member') {
        await deleteMember(confirmAction.userId);
      }

      if (confirmAction.type === 'delete-expense') {
        await deleteExpense(confirmAction.expenseId);
      }

      if (confirmAction.type === 'delete-group') {
        await deleteGroup();
      }

      setConfirmAction(null);
    } finally {
      setConfirmingAction(false);
    }
  };

  // Load data when page opens
  useEffect(() => {
    const loadGroupPage = async () => {
      try {
        const [
          groupRes,
          membersRes,
          expensesRes,
          balancesRes,
          settlementsRes,
          activitiesRes,
        ] =
          await Promise.all([
            fetch(apiUrl(`/groups/${groupId}`)),
            fetch(apiUrl(`/groups/${groupId}/members`)),
            fetch(apiUrl('/expenses')),
            fetch(apiUrl(`/groups/${groupId}/balances`)),
            fetch(apiUrl(`/groups/${groupId}/settlements`)),
            fetch(apiUrl(`/groups/${groupId}/activities?limit=10`)),
          ]);

        const [
          groupData,
          membersData,
          expensesData,
          balancesData,
          settlementsData,
          activitiesData,
        ] = await Promise.all([
          groupRes.json(),
          membersRes.json(),
          expensesRes.json(),
          balancesRes.json(),
          settlementsRes.json(),
          activitiesRes.json(),
        ]);

        setGroup(groupData);
        setCategoriesEnabled(Boolean(groupData.categories_enabled));
        setMembers(membersData);
        setExpenses(
          expensesData.filter(
            (expense: Expense) => expense.group_id === Number(groupId)
          )
        );
        setBalances(balancesData);
        setSettlements(settlementsData);
        setActivities(activitiesData);
      } catch {
        showPageError(t('unableToLoadGroup'));
      }
    };

    loadGroupPage();
  }, [groupId, showPageError, t]);

  const paidByMember = members
    .map((member) => ({
      name: member.name,
      total: expenses
        .filter((expense) => expense.paid_by === member.id)
        .reduce((sum, expense) => sum + expense.amount, 0),
    }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total);

  const spentByCategory = expenseCategories
    .map((expenseCategory) => ({
      name: t(expenseCategory.labelKey),
      total: expenses
        .filter((expense) => (expense.category || 'Other') === expenseCategory.value)
        .reduce((sum, expense) => sum + expense.amount, 0),
    }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total);

  return (
    <>
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {group ? group.name : ' '}
        </h1>

        {members.length > 0 && (
          <div className="mt-3 flex items-center gap-3">
            <div className="flex -space-x-2">
              {members.slice(0, 5).map((member) => (
                <span key={member.id} className="rounded-full ring-2 ring-[#f4f5f7]">
                  <Avatar name={member.name} size="sm" />
                </span>
              ))}
            </div>
            <span className="text-sm text-slate-500">
              {members.length} · {t('members').toLowerCase()}
            </span>
          </div>
        )}

        <div className="mt-4 empty:hidden">
          <FeedbackMessage feedback={pageFeedback.feedback} />
        </div>
      </div>

      {section === 'overview' && (
        <div className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 p-6 text-white shadow-lg shadow-emerald-900/10">
            <p className="text-sm font-medium text-emerald-100">{t('totalSpent')}</p>
            <p className="mt-1 text-4xl font-bold tracking-tight">
              <Money value={totalSpent} />
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-xs font-medium text-emerald-100">{t('outstanding')}</p>
                <p className="mt-1 text-lg font-semibold">
                  <Money value={totalOutstanding} />
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-xs font-medium text-emerald-100">{t('settled')}</p>
                <p className="mt-1 text-lg font-semibold">
                  <Money value={totalSettled} />
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="card">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold">{t('balances')}</h2>
                {balances.length > 0 && (
                  <Link
                    href={groupHref(groupId, 'settlements')}
                    className="text-sm font-semibold text-emerald-700"
                  >
                    {t('settle')} →
                  </Link>
                )}
              </div>

              <div className="space-y-2">
                {balances.length === 0 && (
                  <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                    <CheckCircle2 size={18} />
                    {t('everyoneSettled')}
                  </p>
                )}

                {balances.slice(0, 3).map((balance, index) => (
                  <BalanceRow
                    key={index}
                    balance={balance}
                    owesLabel={t('owes')}
                  />
                ))}
              </div>
            </section>

            <section className="card">
              <h2 className="card-title">{t('recentExpenses')}</h2>

              <div className="space-y-1">
                {recentExpenses.length === 0 && (
                  <p className="empty">{t('noExpensesYet')}</p>
                )}

                {recentExpenses.map((expense) => (
                  <div key={expense.id} className="flex items-center gap-3 py-2">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                      <Receipt size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{expense.description}</p>
                      <p className="truncate text-sm text-slate-500">
                        {t('paidBy')} {getMemberName(expense.paid_by)}
                      </p>
                    </div>
                    <Money value={expense.amount} className="font-semibold" />
                  </div>
                ))}
              </div>
            </section>

            <section className="card">
              <h2 className="card-title">{t('recentSettlements')}</h2>

              <div className="space-y-1">
                {recentSettlements.length === 0 && (
                  <p className="empty">{t('noSettlementsYet')}</p>
                )}

                {recentSettlements.map((settlement) => (
                  <SettlementRow
                    key={settlement.id}
                    from={settlement.from_user_name || getMemberName(settlement.from_user_id)}
                    to={settlement.to_user_name || getMemberName(settlement.to_user_id)}
                    amount={settlement.amount}
                    paidLabel={t('paid')}
                  />
                ))}
              </div>
            </section>

            <section className="card">
              <h2 className="card-title">{t('recentActivity')}</h2>

              <div>
                {activities.length === 0 && (
                  <p className="empty">{t('noActivityYet')}</p>
                )}

                <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                  {activities.slice(0, 6).map((activity) => (
                    <li key={activity.id} className="relative">
                      <span className="absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-white" />
                      <p className="text-sm font-medium text-slate-800">
                        {formatActivityText(activity)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatActivityDate(activity.created_at)}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          </div>
        </div>
      )}

      {section === 'members' && (
        <section className="card">
          <h2 className="card-title">
            {t('members')} ({members.length})
          </h2>

          <div className="mb-5 divide-y divide-slate-100">
            {members.length === 0 && (
              <p className="empty">{t('noMembersYet')}</p>
            )}

            {members.map((member) => (
              <div key={member.id} className="flex items-center gap-3 py-3">
                <Avatar name={member.name} />
                <span className="min-w-0 flex-1 truncate font-medium">{member.name}</span>

                <button
                  onClick={() =>
                    setConfirmAction({
                      type: 'delete-member',
                      userId: member.id,
                      message:
                        `${t('removeMemberConfirmationPrefix')} ${member.name} ${t('removeMemberConfirmationSuffix')}`.trim(),
                    })
                  }
                  aria-label={`${t('delete')} ${member.name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              className="field"
              placeholder={t('memberName')}
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addMember()}
            />

            <button
              onClick={addMember}
              disabled={addingMember}
              className="btn btn-primary shrink-0"
            >
              <UserPlus size={18} />
              {addingMember ? t('adding') : t('add')}
            </button>
          </div>

          <div className="mt-4 empty:hidden">
            <FeedbackMessage feedback={memberFeedback.feedback} />
          </div>
        </section>
      )}

      {section === 'expenses' && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <section className="card">
            <h2 className="card-title">{t('addExpense')}</h2>

            <div className="space-y-3">
              <input
                className="field"
                placeholder={t('descriptionPlaceholder')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <div className="relative">
                <input
                  className="field pr-10"
                  placeholder={t('amount')}
                  type="number"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-slate-400">
                  ₸
                </span>
              </div>

              <select
                className="field"
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
              >
                <option value="">{t('whoPaid')}</option>

                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>

              {group?.categories_enabled && (
                <div>
                  <label className="label">{t('category')}</label>
                  <select
                    className="field"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {expenseCategories.map((expenseCategory) => (
                      <option
                        key={expenseCategory.value}
                        value={expenseCategory.value}
                      >
                        {t(expenseCategory.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="label">{t('splitType')}</label>
                <SplitTypePicker
                  value={splitType}
                  labels={splitTypeLabels}
                  onChange={(nextSplitType) => {
                    setSplitType(nextSplitType);
                    resetSplitValues();
                  }}
                />
              </div>

              {splitType !== 'equal' && (
                <SplitValuesEditor
                  members={members}
                  splitType={splitType}
                  values={splitValues}
                  onChange={setSplitValues}
                />
              )}

              <button
                onClick={addExpense}
                disabled={addingExpense}
                className="btn btn-primary w-full"
              >
                <Plus size={18} />
                {addingExpense ? t('adding') : t('addExpense')}
              </button>

              <div className="empty:hidden">
                <FeedbackMessage feedback={expenseFormFeedback.feedback} />
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">
              {t('expenses')} ({expenses.length})
            </h2>

            <div className="mb-4 empty:hidden">
              <FeedbackMessage feedback={expenseListFeedback.feedback} />
            </div>

            <div className="space-y-3">
              {expenses.length === 0 && (
                <p className="empty">{t('noExpensesYet')}</p>
              )}

              {[...expenses].reverse().map((expense) => {
                const payer = members.find((m) => m.id === expense.paid_by);
                const isEditing = editingExpenseId === expense.id;

                return (
                  <div
                    key={expense.id}
                    className="rounded-2xl p-4 ring-1 ring-slate-200/80"
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <input
                          className="field"
                          placeholder={t('descriptionPlaceholder')}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                        />

                        <input
                          className="field"
                          placeholder={t('amount')}
                          type="number"
                          inputMode="decimal"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                        />

                        <select
                          className="field"
                          value={editPaidBy}
                          onChange={(e) => setEditPaidBy(e.target.value)}
                        >
                          <option value="">{t('whoPaid')}</option>

                          {members.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.name}
                            </option>
                          ))}
                        </select>

                        {group?.categories_enabled && (
                          <select
                            className="field"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                          >
                            {expenseCategories.map((expenseCategory) => (
                              <option
                                key={expenseCategory.value}
                                value={expenseCategory.value}
                              >
                                {t(expenseCategory.labelKey)}
                              </option>
                            ))}
                          </select>
                        )}

                        <SplitTypePicker
                          value={editSplitType}
                          labels={splitTypeLabels}
                          onChange={(nextSplitType) => {
                            setEditSplitType(nextSplitType);
                            resetEditSplitValues();
                          }}
                        />

                        {editSplitType !== 'equal' && (
                          <SplitValuesEditor
                            members={members}
                            splitType={editSplitType}
                            values={editSplitValues}
                            onChange={setEditSplitValues}
                          />
                        )}

                        <div className="grid grid-cols-2 gap-3">
                          <button
                            onClick={cancelExpenseEdit}
                            disabled={savingExpense}
                            className="btn btn-secondary btn-sm"
                          >
                            {t('cancel')}
                          </button>

                          <button
                            onClick={saveExpenseEdit}
                            disabled={savingExpense}
                            className="btn btn-primary btn-sm"
                          >
                            {savingExpense ? t('saving') : t('save')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-start gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                            <Receipt size={20} />
                          </span>

                          <div className="min-w-0 flex-1">
                            <h3 className="truncate font-semibold">{expense.description}</h3>
                            <p className="text-sm text-slate-500">
                              {t('paidBy')}{' '}
                              <span className="font-medium text-slate-700">
                                {payer ? payer.name : `User #${expense.paid_by}`}
                              </span>
                            </p>
                          </div>

                          <Money value={expense.amount} className="text-lg font-bold" />
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <span className="chip">
                            {splitTypeLabels[expense.split_type || 'equal']}
                          </span>
                          {group?.categories_enabled && (
                            <span className="chip">
                              {t('category')}: {getCategoryLabel(expense.category)}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 rounded-xl bg-slate-50 p-3">
                          <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                            {t('shares')}
                          </p>
                          <div className="space-y-1">
                            {expense.participants.map((participant) => (
                              <div
                                key={participant.user_id}
                                className="flex items-center justify-between text-sm"
                              >
                                <span className="truncate text-slate-600">
                                  {participant.user_name ||
                                    getMemberName(participant.user_id)}
                                </span>
                                <Money
                                  value={participant.share_amount}
                                  className="font-medium text-slate-900"
                                />
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="mt-3 flex justify-end gap-2">
                          <button
                            onClick={() => startEditingExpense(expense)}
                            disabled={confirmingAction}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
                          >
                            <Pencil size={15} />
                            {t('edit')}
                          </button>

                          <button
                            onClick={() =>
                              setConfirmAction({
                                type: 'delete-expense',
                                expenseId: expense.id,
                                message: `${t('delete')} "${expense.description}"?`,
                              })
                            }
                            disabled={confirmingAction}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-red-600 transition hover:bg-red-50"
                          >
                            <Trash2 size={15} />
                            {t('delete')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {section === 'settlements' && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <section className="card">
            <h2 className="card-title">{t('balances')}</h2>

            <div className="mb-4 empty:hidden">
              <FeedbackMessage feedback={settlementFeedback.feedback} />
            </div>

            <div className="space-y-2">
              {balances.length === 0 && (
                <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                  <CheckCircle2 size={18} />
                  {t('everyoneSettled')}
                </p>
              )}

              {balances.map((balance, index) => (
                <BalanceRow
                  key={index}
                  balance={balance}
                  owesLabel={t('owes')}
                  action={
                    <button
                      onClick={() => openSettlementModal(balance)}
                      disabled={recordingSettlement}
                      className="btn btn-primary btn-sm"
                    >
                      {t('settle')}
                    </button>
                  }
                />
              ))}
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">{t('settlementHistory')}</h2>

            <div className="space-y-1">
              {settlements.length === 0 && (
                <p className="empty">{t('noSettlementsYet')}</p>
              )}

              {settlements.map((settlement) => (
                <SettlementRow
                  key={settlement.id}
                  from={settlement.from_user_name || getMemberName(settlement.from_user_id)}
                  to={settlement.to_user_name || getMemberName(settlement.to_user_id)}
                  amount={settlement.amount}
                  paidLabel={t('paid')}
                />
              ))}
            </div>
          </section>
        </div>
      )}

      {section === 'analytics' && (
        <div className="space-y-5">
          {expenses.length === 0 && settlements.length === 0 && (
            <p className="card text-sm text-slate-500">{t('noAnalyticsYet')}</p>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div className="card col-span-2 md:col-span-1">
              <p className="text-sm text-slate-500">{t('totalSpent')}</p>
              <p className="mt-1 text-2xl font-bold">
                <Money value={totalSpent} />
              </p>
            </div>

            <div className="card">
              <p className="text-sm text-slate-500">{t('expenses')}</p>
              <p className="mt-1 text-2xl font-bold">{expenses.length}</p>
            </div>

            <div className="card">
              <p className="text-sm text-slate-500">{t('settled')}</p>
              <p className="mt-1 text-2xl font-bold">
                <Money value={totalSettled} />
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {paidByMember.length > 0 && (
              <section className="card">
                <h2 className="card-title">{t('paidByMember')}</h2>
                <BarList rows={paidByMember} />
              </section>
            )}

            {group?.categories_enabled && spentByCategory.length > 0 && (
              <section className="card">
                <h2 className="card-title">{t('spentByCategory')}</h2>
                <BarList rows={spentByCategory} />
              </section>
            )}
          </div>
        </div>
      )}

      {section === 'settings' && (
        <div className="space-y-5">
          <section className="card">
            <h2 className="card-title mb-3">{t('inviteCode')}</h2>

            <p className="mb-5 rounded-2xl bg-slate-50 py-4 text-center font-mono text-3xl font-bold tracking-[0.3em] text-slate-900">
              {group?.invite_code || '------'}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button onClick={copyInviteCode} className="btn btn-secondary">
                <Copy size={18} />
                {t('copyInviteCode')}
              </button>

              <button onClick={copyInviteLink} className="btn btn-primary">
                <Share2 size={18} />
                {isNative ? t('shareInviteLink') : t('copyInviteLink')}
              </button>
            </div>

            <div className="mt-4 empty:hidden">
              <FeedbackMessage feedback={inviteFeedback.feedback} />
            </div>
          </section>

          <section className="card">
            <h2 className="card-title mb-2">{t('expenseCategories')}</h2>
            <p className="mb-5 text-sm leading-relaxed text-slate-500">
              {t('expenseCategoriesDescription')}
            </p>

            <label className="mb-5 flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-slate-50 p-4">
              <span className="font-medium">{t('enableCategories')}</span>
              <input
                type="checkbox"
                className="peer sr-only"
                checked={categoriesEnabled}
                onChange={(e) => setCategoriesEnabled(e.target.checked)}
              />
              <span className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-emerald-600 after:absolute after:top-1 after:left-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
            </label>

            <button
              onClick={saveGroupSettings}
              disabled={savingSettings}
              className="btn btn-primary w-full sm:w-auto"
            >
              {savingSettings ? t('saving') : t('saveSettings')}
            </button>

            <div className="mt-4 empty:hidden">
              <FeedbackMessage feedback={settingsFeedback.feedback} />
            </div>
          </section>

          <section className="card ring-red-100">
            <h2 className="card-title mb-2">{t('groupSettings')}</h2>
            <p className="mb-5 text-sm text-slate-500">{t('manageGroupActions')}</p>

            <button
              onClick={() =>
                setConfirmAction({
                  type: 'delete-group',
                  message: t('deleteGroupConfirmation'),
                })
              }
              disabled={confirmingAction}
              className="btn btn-danger w-full sm:w-auto"
            >
              <Trash2 size={18} />
              {confirmingAction ? t('deleting') : t('deleteGroup')}
            </button>
          </section>
        </div>
      )}

      {/* Confirmation dialog */}
      <Sheet
        open={confirmAction !== null}
        onClose={() => !confirmingAction && setConfirmAction(null)}
      >
        <h2 className="mb-2 text-xl font-semibold">{t('areYouSure')}</h2>
        <p className="mb-6 text-slate-600">{confirmAction?.message}</p>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setConfirmAction(null)}
            disabled={confirmingAction}
            className="btn btn-secondary"
          >
            {t('cancel')}
          </button>

          <button
            onClick={handleConfirm}
            disabled={confirmingAction}
            className="btn btn-danger"
          >
            {confirmingAction ? t('deleting') : t('confirm')}
          </button>
        </div>
      </Sheet>

      {/* Settle-up dialog */}
      <Sheet
        open={settlementBalance !== null}
        onClose={() => !recordingSettlement && closeSettlementModal()}
      >
        {settlementBalance && (
          <>
            <h2 className="mb-4 text-xl font-semibold">{t('settleBalance')}</h2>

            <div className="mb-5 flex items-center gap-3 rounded-2xl bg-slate-50 p-4">
              <Avatar name={settlementBalance.from_user_name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-slate-600">
                  {settlementBalance.from_user_name} {t('owes')}{' '}
                  {settlementBalance.to_user_name}
                </p>
                <p className="text-2xl font-bold">
                  <Money value={settlementBalance.amount} />
                </p>
              </div>
              <Avatar name={settlementBalance.to_user_name} />
            </div>

            <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
              {(['full', 'partial'] as SettlementMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setSettlementMode(mode)}
                  aria-pressed={settlementMode === mode}
                  className={`h-10 rounded-xl text-sm font-semibold transition ${
                    settlementMode === mode
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {mode === 'full' ? t('fullAmount') : t('partialAmount')}
                </button>
              ))}
            </div>

            {settlementMode === 'partial' && (
              <div className="mb-5">
                <label className="label">{t('amountToSettle')}</label>
                <input
                  className="field"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max={settlementBalance.amount}
                  placeholder={t('amountToSettle')}
                  value={partialSettlementAmount}
                  onChange={(e) => setPartialSettlementAmount(e.target.value)}
                />
              </div>
            )}

            <div className="mb-4 empty:hidden">
              <FeedbackMessage feedback={settlementFeedback.feedback} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={closeSettlementModal}
                disabled={recordingSettlement}
                className="btn btn-secondary"
              >
                {t('cancel')}
              </button>

              <button
                onClick={settleBalance}
                disabled={recordingSettlement}
                className="btn btn-primary"
              >
                {recordingSettlement ? t('recording') : t('confirmSettlement')}
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

function BalanceRow({
  balance,
  owesLabel,
  action,
}: {
  balance: Balance;
  owesLabel: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-red-50/70 p-3 ring-1 ring-red-100">
      <Avatar name={balance.from_user_name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-slate-600">
          <span className="font-semibold text-slate-900">{balance.from_user_name}</span>{' '}
          {owesLabel}{' '}
          <span className="font-semibold text-slate-900">{balance.to_user_name}</span>
        </p>
        <Money value={balance.amount} className="text-lg font-bold text-red-600" />
      </div>
      {action}
    </div>
  );
}

function SettlementRow({
  from,
  to,
  amount,
  paidLabel,
}: {
  from: string;
  to: string;
  amount: number;
  paidLabel: string;
}) {
  return (
    <div className="flex items-center gap-3 py-2">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
        <ArrowLeftRight size={18} />
      </span>
      <p className="min-w-0 flex-1 truncate text-sm text-slate-600">
        <span className="font-semibold text-slate-900">{from}</span> {paidLabel}{' '}
        <span className="font-semibold text-slate-900">{to}</span>
      </p>
      <Money value={amount} className="font-semibold text-emerald-700" />
    </div>
  );
}

function SplitTypePicker({
  value,
  labels,
  onChange,
}: {
  value: SplitType;
  labels: Record<SplitType, string>;
  onChange: (value: SplitType) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
      {(['equal', 'percentage', 'exact'] as SplitType[]).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={value === option}
          className={`h-10 truncate rounded-xl px-2 text-sm font-semibold transition ${
            value === option
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          {labels[option]}
        </button>
      ))}
    </div>
  );
}

function SplitValuesEditor({
  members,
  splitType,
  values,
  onChange,
}: {
  members: User[];
  splitType: SplitType;
  values: Record<number, string>;
  onChange: (values: Record<number, string>) => void;
}) {
  const total = members.reduce(
    (sum, member) => sum + Number(values[member.id] || 0),
    0
  );

  return (
    <div className="space-y-2 rounded-2xl bg-slate-50 p-3">
      {members.map((member) => (
        <div key={member.id} className="flex items-center gap-3">
          <Avatar name={member.name} size="sm" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">
            {member.name}
          </span>
          <div className="relative w-32">
            <input
              className="field h-10 rounded-xl bg-white pr-8 text-right"
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={values[member.id] || ''}
              onChange={(e) =>
                onChange({
                  ...values,
                  [member.id]: e.target.value,
                })
              }
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-400">
              {splitType === 'percentage' ? '%' : '₸'}
            </span>
          </div>
        </div>
      ))}
      <p className="pt-1 text-right text-xs font-medium text-slate-500 tabular-nums">
        Σ {formatMoneyValue(total)} {splitType === 'percentage' ? '%' : '₸'}
      </p>
    </div>
  );
}

function BarList({ rows }: { rows: { name: string; total: number }[] }) {
  const max = Math.max(...rows.map((row) => row.total), 1);

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.name}>
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="truncate font-medium text-slate-700">{row.name}</span>
            <Money value={row.total} className="font-semibold" />
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${(row.total / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
