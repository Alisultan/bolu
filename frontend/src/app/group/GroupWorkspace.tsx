'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  ArrowLeftRight,
  Camera,
  Check,
  CheckCircle2,
  CircleHelp,
  Copy,
  Download,
  MessageCircle,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  Send,
  Share2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';

import { useCurrency } from '../components/CurrencyProvider';
import { Avatar, Money, Sheet, formatMoney } from '../components/ui';
import { FeedbackMessage, useFeedback } from '../components/useFeedback';
import { useLanguage } from '../i18n/LanguageProvider';
import type { Language, TranslationKey } from '../i18n/translations';
import { api, apiError } from '../lib/api';
import { translateError } from '../lib/errors';
import { groupHref, inviteLink } from '../lib/routes';

const isNative = Capacitor.isNativePlatform();

// Copy text, using the native clipboard inside the phone apps.
const copyText = (text: string) =>
  isNative ? Clipboard.write({ string: text }) : navigator.clipboard.writeText(text);

type Member = {
  id: number;
  name: string;
  registered: boolean;
  is_me: boolean;
  // Positive: the group owes them. Negative: they owe the group.
  net_balance: number;
};

type Group = {
  id: number;
  name: string;
  created_by: number;
  categories_enabled: boolean;
  simplify_debts: boolean;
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
  currency: string;
  description: string;
  category: string;
  notes: string;
  expense_date: string;
  repeat: RepeatOption;
  has_receipt: boolean;
  comment_count: number;
  split_type: SplitType;
  participants: ExpenseParticipant[];
};

type RepeatOption = 'none' | 'weekly' | 'monthly';

type Comment = {
  id: number;
  text: string;
  user_name: string;
  is_mine: boolean;
  created_at: string;
};

type Balance = {
  from_user_id: number;
  from_user_name: string;
  to_user_id: number;
  to_user_name: string;
  amount: number;
  currency: string;
};

type Settlement = {
  id: number;
  from_user_id: number;
  from_user_name: string;
  to_user_id: number;
  to_user_name: string;
  amount: number;
  currency: string;
  created_at?: string;
};

type ActivityMetadata = {
  expense_description?: string;
  amount?: number;
  currency?: string;
  recurring?: boolean;
  other_user_name?: string;
  member_name?: string;
  claimed_name?: string;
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

// The fields of the add-expense and edit-expense forms.
type ExpenseDraft = {
  description: string;
  amount: string;
  paidBy: string;
  category: string;
  splitType: SplitType;
  splitValues: Record<number, string>;
  participantIds: number[];
  date: string;
  notes: string;
  currency: string;
  repeat: RepeatOption;
  // A JPEG data URL; undefined keeps the saved photo, '' removes it.
  receipt?: string;
};

const expenseCategories = [
  { value: 'Food', labelKey: 'food' },
  { value: 'Transport', labelKey: 'transport' },
  { value: 'Rent', labelKey: 'rent' },
  { value: 'Entertainment', labelKey: 'entertainment' },
  { value: 'Shopping', labelKey: 'shopping' },
  { value: 'Other', labelKey: 'other' },
] satisfies { value: string; labelKey: TranslationKey }[];

const localeByLanguage: Record<Language, string> = {
  en: 'en-US',
  ru: 'ru-RU',
  kz: 'kk-KZ',
};

const todayInputValue = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

const toInputDate = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return todayInputValue();
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

// Midday local time, so the date doesn't move when shown in another time zone.
const fromInputDate = (value: string) =>
  value ? new Date(`${value}T12:00:00`).toISOString() : undefined;

const emptyDraft = (memberIds: number[], myId?: number, currency = 'KZT'): ExpenseDraft => ({
  description: '',
  amount: '',
  paidBy: myId ? String(myId) : '',
  category: 'Other',
  splitType: 'equal',
  splitValues: {},
  participantIds: memberIds,
  date: todayInputValue(),
  notes: '',
  currency,
  repeat: 'none',
  receipt: undefined,
});

// Shrink a photo to at most 1280px and JPEG quality 0.7 so it uploads fast.
const compressImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('not an image'));
      image.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

export default function GroupWorkspace({ section }: Props) {
  const { t, language } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();
  const groupId = searchParams.get('id') ?? '';
  const { currency: myCurrency, convert, format } = useCurrency();

  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);

  const [memberName, setMemberName] = useState('');
  const [draft, setDraft] = useState<ExpenseDraft>(emptyDraft([]));
  const [editingExpenseId, setEditingExpenseId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<ExpenseDraft>(emptyDraft([]));
  const [search, setSearch] = useState('');
  const [receiptView, setReceiptView] = useState<string | null>(null);
  const [commentsFor, setCommentsFor] = useState<Expense | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [settlementBalance, setSettlementBalance] = useState<Balance | null>(null);
  const [settlementMode, setSettlementMode] = useState<SettlementMode>('full');
  const [partialSettlementAmount, setPartialSettlementAmount] = useState('');
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [categoriesEnabled, setCategoriesEnabled] = useState(false);
  const [simplifyDebts, setSimplifyDebts] = useState(true);
  const [addingMember, setAddingMember] = useState(false);
  const [addingExpense, setAddingExpense] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [confirmingAction, setConfirmingAction] = useState(false);
  const [recordingSettlement, setRecordingSettlement] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const memberFeedback = useFeedback(4000);
  const expenseFormFeedback = useFeedback(4000);
  const expenseListFeedback = useFeedback(4000);
  const settlementFeedback = useFeedback(4000);
  const settingsFeedback = useFeedback(4000);
  const inviteFeedback = useFeedback();
  const pageFeedback = useFeedback(6000);
  const showPageError = pageFeedback.showError;

  const me = members.find((member) => member.is_me);
  const memberIds = members.map((member) => member.id);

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

  const formatActivityDate = (value: string) => {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfActivityDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dayDifference =
      (startOfToday.getTime() - startOfActivityDay.getTime()) / (1000 * 60 * 60 * 24);
    const time = date.toLocaleTimeString(localeByLanguage[language], {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (dayDifference === 0) return `${t('today')}, ${time}`;
    if (dayDifference === 1) return `${t('yesterday')}, ${time}`;

    return date.toLocaleDateString(localeByLanguage[language], {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatActivityText = (activity: Activity) => {
    const metadata = activity.metadata || {};
    const memberName = metadata.member_name || activity.actor_name;
    const expenseDescription = metadata.expense_description || activity.description;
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
        return metadata.recurring
          ? `${t('activityRepeated')} "${expenseDescription}"`
          : `${activity.actor_name} ${t('activityExpenseAdded')} "${expenseDescription}"`;
      case 'comment_added':
        return `${activity.actor_name} ${t('activityCommented')} "${expenseDescription}"`;
      case 'expense_updated':
        return `${activity.actor_name} ${t('activityExpenseUpdated')} "${expenseDescription}"`;
      case 'expense_deleted':
        return `${activity.actor_name} ${t('activityExpenseDeleted')} "${expenseDescription}"`;
      case 'settlement_created':
        return `${activity.actor_name} ${t('activitySettlementCreated')} ${format(amount, metadata.currency || 'KZT')} ${t('activityWith')} ${metadata.other_user_name || ''}`;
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

  const totalSpent = expenses.reduce(
    (sum, expense) => sum + convert(expense.amount, expense.currency),
    0
  );
  const totalOutstanding = balances.reduce((sum, balance) => sum + balance.amount, 0);
  const totalSettled = settlements.reduce(
    (sum, settlement) => sum + convert(settlement.amount, settlement.currency),
    0
  );
  const recentExpenses = expenses.slice(0, 3);
  const recentSettlements = settlements.slice(0, 3);
  const myBalance = me?.net_balance ?? 0;

  const searchText = search.trim().toLowerCase();
  const visibleExpenses = searchText
    ? expenses.filter((expense) =>
        [expense.description, expense.notes, getMemberName(expense.paid_by)]
          .join(' ')
          .toLowerCase()
          .includes(searchText)
      )
    : expenses;

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  const fetchMembers = useCallback(async () => {
    const data = await api<Member[]>(`/groups/${groupId}/members`);
    if (!apiError(data)) setMembers(data);
    return data;
  }, [groupId]);

  const fetchExpenses = useCallback(async () => {
    const data = await api<Expense[]>(`/groups/${groupId}/expenses`);
    if (!apiError(data)) setExpenses(data);
  }, [groupId]);

  const fetchBalances = useCallback(async () => {
    const data = await api<Balance[]>(`/groups/${groupId}/balances`);
    if (!apiError(data)) setBalances(data);
  }, [groupId]);

  const fetchSettlements = useCallback(async () => {
    const data = await api<Settlement[]>(`/groups/${groupId}/settlements`);
    if (!apiError(data)) setSettlements(data);
  }, [groupId]);

  const fetchActivities = useCallback(async () => {
    const data = await api<Activity[]>(`/groups/${groupId}/activities?limit=10`);
    if (!apiError(data)) setActivities(data);
  }, [groupId]);

  // After a change: balances, people's totals and the activity feed move too.
  const refreshTotals = () => {
    fetchMembers();
    fetchBalances();
    fetchActivities();
  };

  useEffect(() => {
    const loadGroupPage = async () => {
      try {
        const groupData = await api<Group>(`/groups/${groupId}`);
        const error = apiError(groupData);

        if (error) {
          showPageError(error === 'Group not found' ? t('unableToLoadGroup') : translateError(error, t));
          return;
        }

        setGroup(groupData);
        setGroupNameDraft(groupData.name);
        setCategoriesEnabled(Boolean(groupData.categories_enabled));
        setSimplifyDebts(Boolean(groupData.simplify_debts));

        const [membersData] = await Promise.all([
          fetchMembers(),
          fetchExpenses(),
          fetchBalances(),
          fetchSettlements(),
          fetchActivities(),
        ]);

        if (!apiError(membersData)) {
          const myId = membersData.find((member) => member.is_me)?.id;
          setDraft(emptyDraft(membersData.map((member) => member.id), myId, myCurrency));
        }
      } catch {
        showPageError(t('unableToLoadGroup'));
      }
    };

    if (groupId) loadGroupPage();
  }, [
    groupId,
    showPageError,
    t,
    fetchMembers,
    fetchExpenses,
    fetchBalances,
    fetchSettlements,
    fetchActivities,
    myCurrency,
  ]);

  // ---------------------------------------------------------------------------
  // Members
  // ---------------------------------------------------------------------------

  const addMember = async () => {
    const value = memberName.trim();

    if (value.length === 0) {
      memberFeedback.showError(t('memberNameCannotBeEmpty'));
      return;
    }

    setAddingMember(true);

    try {
      const data = await api(`/groups/${groupId}/members`, {
        method: 'POST',
        body: value.includes('@') ? { email: value } : { name: value },
      });
      const error = apiError(data);

      if (error) {
        memberFeedback.showError(translateError(error, t));
        return;
      }

      setMemberName('');
      memberFeedback.showSuccess(t('memberAdded'));
      const updated = await fetchMembers();
      // New people are included in the next expense by default.
      if (!apiError(updated)) {
        setDraft((current) => ({
          ...current,
          participantIds: [...new Set([...current.participantIds, data.id])],
        }));
      }
      fetchBalances();
      fetchActivities();
    } catch {
      memberFeedback.showError(t('apiRequestFailed'));
    } finally {
      setAddingMember(false);
    }
  };

  const deleteMember = async (userId: number) => {
    try {
      const data = await api(`/groups/${groupId}/members/${userId}`, { method: 'DELETE' });
      const error = apiError(data);

      if (error) {
        memberFeedback.showError(translateError(error, t));
        return;
      }

      memberFeedback.showSuccess(t('memberRemoved'));
      setDraft((current) => ({
        ...current,
        participantIds: current.participantIds.filter((id) => id !== userId),
      }));
      refreshTotals();
    } catch {
      memberFeedback.showError(t('apiRequestFailed'));
    }
  };

  // ---------------------------------------------------------------------------
  // Expenses
  // ---------------------------------------------------------------------------

  const validateDraft = (current: ExpenseDraft, showError: (message: string) => void) => {
    if (current.description.trim().length === 0) {
      showError(t('descriptionCannotBeEmpty'));
      return false;
    }

    if (!current.amount || Number(current.amount) <= 0) {
      showError(t('amountMustBeGreaterThanZero'));
      return false;
    }

    if (!current.paidBy) {
      showError(t('pleaseSelectWhoPaid'));
      return false;
    }

    if (members.length === 0) {
      showError(t('addMembersFirst'));
      return false;
    }

    if (current.participantIds.length === 0) {
      showError(t('chooseAtLeastOne'));
      return false;
    }

    if (current.splitType === 'equal') return true;

    const total = current.participantIds.reduce(
      (sum, id) => sum + Number(current.splitValues[id] || 0),
      0
    );

    if (current.splitType === 'percentage' && Math.round(total * 100) / 100 !== 100) {
      showError(t('percentagesMustAddTo100'));
      return false;
    }

    if (
      current.splitType === 'exact' &&
      Math.round(total * 100) / 100 !== Math.round(Number(current.amount) * 100) / 100
    ) {
      showError(t('exactSplitMustMatchAmount'));
      return false;
    }

    return true;
  };

  const draftPayload = (current: ExpenseDraft) => ({
    description: current.description.trim(),
    amount: Number(current.amount),
    paid_by: Number(current.paidBy),
    category: current.category,
    notes: current.notes.trim(),
    currency: current.currency,
    repeat: current.repeat,
    ...(current.receipt !== undefined ? { receipt: current.receipt } : {}),
    expense_date: fromInputDate(current.date),
    split_type: current.splitType,
    participants:
      current.splitType === 'equal'
        ? current.participantIds
        : current.participantIds.map((id) => ({
            user_id: id,
            ...(current.splitType === 'exact'
              ? { amount: Number(current.splitValues[id] || 0) }
              : { percentage: Number(current.splitValues[id] || 0) }),
          })),
  });

  const addExpense = async () => {
    const current = draft;
    if (!validateDraft(current, expenseFormFeedback.showError)) return;

    setAddingExpense(true);

    try {
      const newExpense = await api<Expense>('/expenses', {
        method: 'POST',
        body: { group_id: Number(groupId), ...draftPayload(draft) },
      });
      const error = apiError(newExpense);

      if (error) {
        expenseFormFeedback.showError(translateError(error, t));
        return;
      }

      setDraft(emptyDraft(memberIds, me?.id, current.currency));
      expenseFormFeedback.showSuccess(t('expenseSaved'));
      fetchExpenses();
      refreshTotals();
    } catch {
      expenseFormFeedback.showError(t('apiRequestFailed'));
    } finally {
      setAddingExpense(false);
    }
  };

  const deleteExpense = async (expenseId: number) => {
    try {
      await api(`/expenses/${expenseId}`, { method: 'DELETE' });
      setExpenses(expenses.filter((expense) => expense.id !== expenseId));
      expenseListFeedback.showSuccess(t('expenseDeleted'));
      refreshTotals();
    } catch {
      expenseListFeedback.showError(t('apiRequestFailed'));
    }
  };

  const startEditingExpense = (expense: Expense) => {
    setEditingExpenseId(expense.id);
    setEditDraft({
      description: expense.description,
      amount: expense.amount.toString(),
      paidBy: expense.paid_by.toString(),
      category: expense.category || 'Other',
      splitType: expense.split_type || 'equal',
      participantIds: expense.participants.map((participant) => participant.user_id),
      splitValues: expense.participants.reduce<Record<number, string>>(
        (values, participant) => {
          values[participant.user_id] =
            expense.split_type === 'percentage'
              ? ((participant.share_amount / expense.amount) * 100).toFixed(2)
              : participant.share_amount.toString();
          return values;
        },
        {}
      ),
      date: toInputDate(expense.expense_date),
      notes: expense.notes || '',
      currency: expense.currency || 'KZT',
      repeat: expense.repeat || 'none',
      receipt: undefined,
    });
  };

  const cancelExpenseEdit = () => {
    setEditingExpenseId(null);
  };

  const saveExpenseEdit = async () => {
    if (editingExpenseId === null) return;
    if (!validateDraft(editDraft, expenseListFeedback.showError)) return;

    setSavingExpense(true);

    try {
      const updatedExpense = await api<Expense>(`/expenses/${editingExpenseId}`, {
        method: 'PUT',
        body: draftPayload(editDraft),
      });
      const error = apiError(updatedExpense);

      if (error) {
        expenseListFeedback.showError(translateError(error, t));
        return;
      }

      setEditingExpenseId(null);
      expenseListFeedback.showSuccess(t('expenseUpdated'));
      fetchExpenses();
      refreshTotals();
    } catch {
      expenseListFeedback.showError(t('apiRequestFailed'));
    } finally {
      setSavingExpense(false);
    }
  };

  const openReceipt = async (expense: Expense) => {
    try {
      const data = await api<{ receipt: string }>(`/expenses/${expense.id}/receipt`);
      if (!apiError(data)) setReceiptView(data.receipt);
    } catch {
      expenseListFeedback.showError(t('apiRequestFailed'));
    }
  };

  const openComments = async (expense: Expense) => {
    setCommentsFor(expense);
    setComments([]);
    setCommentText('');

    try {
      const data = await api<Comment[]>(`/expenses/${expense.id}/comments`);
      if (!apiError(data)) setComments(data);
    } catch {
      expenseListFeedback.showError(t('apiRequestFailed'));
    }
  };

  const sendComment = async () => {
    if (!commentsFor || commentText.trim().length === 0) return;

    setSendingComment(true);

    try {
      const data = await api<Comment>(`/expenses/${commentsFor.id}/comments`, {
        method: 'POST',
        body: { text: commentText.trim() },
      });

      if (!apiError(data)) {
        setComments([...comments, data]);
        setCommentText('');
        setExpenses((current) =>
          current.map((expense) =>
            expense.id === commentsFor.id
              ? { ...expense, comment_count: expense.comment_count + 1 }
              : expense
          )
        );
        fetchActivities();
      }
    } catch {
      expenseListFeedback.showError(t('apiRequestFailed'));
    } finally {
      setSendingComment(false);
    }
  };

  const deleteComment = async (commentId: number) => {
    await api(`/comments/${commentId}`, { method: 'DELETE' });
    setComments(comments.filter((comment) => comment.id !== commentId));
    setExpenses((current) =>
      current.map((expense) =>
        expense.id === commentsFor?.id
          ? { ...expense, comment_count: Math.max(0, expense.comment_count - 1) }
          : expense
      )
    );
  };

  const exportCsv = async () => {
    const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const header = [
      t('date'),
      t('descriptionPlaceholder').split(',')[0],
      t('category'),
      t('paidBy'),
      t('amount'),
      t('currency'),
      t('splitType'),
      ...members.map((member) => member.name),
      t('notes'),
    ];
    const rows = [...expenses].reverse().map((expense) => [
      toInputDate(expense.expense_date),
      expense.description,
      getCategoryLabel(expense.category),
      getMemberName(expense.paid_by),
      expense.amount,
      expense.currency,
      splitTypeLabels[expense.split_type],
      ...members.map(
        (member) =>
          expense.participants.find((participant) => participant.user_id === member.id)
            ?.share_amount ?? 0
      ),
      expense.notes || '',
    ]);
    const csv = '﻿' + [header, ...rows].map((row) => row.map(quote).join(',')).join('\n');
    const fileName = `${(group?.name || 'bolu').replace(/[^\p{L}\p{N}]+/gu, '-')}-expenses.csv`;

    try {
      if (isNative) {
        const file = await Filesystem.writeFile({
          path: fileName,
          data: csv,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({ title: fileName, files: [file.uri] }).catch(() => {});
        return;
      }

      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      settingsFeedback.showError(t('apiRequestFailed'));
    }
  };

  // ---------------------------------------------------------------------------
  // Group settings and invites
  // ---------------------------------------------------------------------------

  const deleteGroup = async () => {
    try {
      await api(`/groups/${groupId}`, { method: 'DELETE' });
      router.push('/');
    } catch {
      settingsFeedback.showError(t('apiRequestFailed'));
    }
  };

  const saveGroupSettings = async () => {
    if (groupNameDraft.trim().length === 0) {
      settingsFeedback.showError(t('groupNameCannotBeEmpty'));
      return;
    }

    setSavingSettings(true);

    try {
      const updatedGroup = await api<Group>(`/groups/${groupId}/settings`, {
        method: 'PUT',
        body: {
          name: groupNameDraft.trim(),
          categories_enabled: categoriesEnabled,
          simplify_debts: simplifyDebts,
        },
      });
      const error = apiError(updatedGroup);

      if (error) {
        settingsFeedback.showError(translateError(error, t));
        return;
      }

      setGroup(updatedGroup);
      setGroupNameDraft(updatedGroup.name);
      setCategoriesEnabled(updatedGroup.categories_enabled);
      setSimplifyDebts(updatedGroup.simplify_debts);
      settingsFeedback.showSuccess(t('settingsSaved'));
      fetchBalances();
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

  // ---------------------------------------------------------------------------
  // Settling up
  // ---------------------------------------------------------------------------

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
      settlementMode === 'full' ? settlementBalance.amount : Number(partialSettlementAmount);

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
      const settlementData = await api('/settlements', {
        method: 'POST',
        body: {
          group_id: Number(groupId),
          from_user: settlementBalance.from_user_id,
          to_user: settlementBalance.to_user_id,
          amount: settlementAmount,
          currency: myCurrency,
        },
      });
      const error = apiError(settlementData);

      if (error) {
        settlementFeedback.showError(translateError(error, t));
        return;
      }

      closeSettlementModal();
      settlementFeedback.showSuccess(t('settlementRecorded'));
      fetchSettlements();
      refreshTotals();
    } catch {
      settlementFeedback.showError(t('apiRequestFailed'));
    } finally {
      setRecordingSettlement(false);
    }
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;

    setConfirmingAction(true);

    try {
      if (confirmAction.type === 'delete-member') await deleteMember(confirmAction.userId);
      if (confirmAction.type === 'delete-expense') await deleteExpense(confirmAction.expenseId);
      if (confirmAction.type === 'delete-group') await deleteGroup();
      setConfirmAction(null);
    } finally {
      setConfirmingAction(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Derived numbers for analytics
  // ---------------------------------------------------------------------------

  const paidByMember = members
    .map((member) => ({
      name: member.name,
      total: expenses
        .filter((expense) => expense.paid_by === member.id)
        .reduce((sum, expense) => sum + convert(expense.amount, expense.currency), 0),
    }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total);

  const spentByCategory = expenseCategories
    .map((expenseCategory) => ({
      name: t(expenseCategory.labelKey),
      total: expenses
        .filter((expense) => (expense.category || 'Other') === expenseCategory.value)
        .reduce((sum, expense) => sum + convert(expense.amount, expense.currency), 0),
    }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total);

  const expenseFormFields = (
    current: ExpenseDraft,
    update: (next: ExpenseDraft) => void
  ) => (
    <ExpenseFields
      draft={current}
      onChange={update}
      members={members}
      categoriesEnabled={Boolean(group?.categories_enabled)}
      splitTypeLabels={splitTypeLabels}
      t={t}
      onPhotoError={(message) => expenseFormFeedback.showError(message)}
    />
  );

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
            <p className="text-sm font-medium text-emerald-100">{t('yourBalance')}</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">
              {Math.abs(myBalance) < 0.01 ? (
                t('settledUp')
              ) : (
                <>
                  <span className="mr-2 text-lg font-semibold text-emerald-100">
                    {myBalance > 0 ? t('youAreOwed') : t('youOwe')}
                  </span>
                  <Money value={Math.abs(myBalance)} />
                </>
              )}
            </p>

            <div className="mt-6 grid grid-cols-3 gap-2">
              {[
                { label: t('totalSpent'), value: totalSpent },
                { label: t('outstanding'), value: totalOutstanding },
                { label: t('settled'), value: totalSettled },
              ].map((item) => (
                <div key={item.label} className="min-w-0 rounded-2xl bg-white/10 p-3">
                  <p className="truncate text-xs font-medium text-emerald-100">{item.label}</p>
                  <p className="mt-1 truncate text-sm font-semibold sm:text-base">
                    <Money value={item.value} />
                  </p>
                </div>
              ))}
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
                  <BalanceRow key={index} balance={balance} owesLabel={t('owes')} />
                ))}
              </div>
            </section>

            <section className="card">
              <h2 className="card-title">{t('recentExpenses')}</h2>

              <div className="space-y-1">
                {recentExpenses.length === 0 && <p className="empty">{t('noExpensesYet')}</p>}

                {recentExpenses.map((expense) => (
                  <div key={expense.id} className="flex items-center gap-3 py-2">
                    <DateBadge iso={expense.expense_date} locale={localeByLanguage[language]} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{expense.description}</p>
                      <p className="truncate text-sm text-slate-500">
                        {t('paidBy')} {getMemberName(expense.paid_by)}
                      </p>
                    </div>
                    <Money value={expense.amount} currency={expense.currency} className="font-semibold" />
                  </div>
                ))}
              </div>
            </section>

            <section className="card">
              <h2 className="card-title">{t('recentSettlements')}</h2>

              <div className="space-y-1">
                {recentSettlements.length === 0 && <p className="empty">{t('noSettlementsYet')}</p>}

                {recentSettlements.map((settlement) => (
                  <SettlementRow
                    key={settlement.id}
                    from={settlement.from_user_name || getMemberName(settlement.from_user_id)}
                    to={settlement.to_user_name || getMemberName(settlement.to_user_id)}
                    amount={settlement.amount}
                    currency={settlement.currency}
                    paidLabel={t('paid')}
                  />
                ))}
              </div>
            </section>

            <section className="card">
              <h2 className="card-title">{t('recentActivity')}</h2>

              {activities.length === 0 && <p className="empty">{t('noActivityYet')}</p>}

              {activities.length > 0 && (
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
              )}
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
            {members.length === 0 && <p className="empty">{t('noMembersYet')}</p>}

            {members.map((member) => (
              <div key={member.id} className="flex items-center gap-3 py-3">
                <Avatar name={member.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {member.name}
                    {member.is_me && (
                      <span className="ml-2 chip bg-emerald-50 text-emerald-700">{t('you')}</span>
                    )}
                    {!member.registered && <span className="ml-2 chip">{t('invited')}</span>}
                  </p>
                  <NetBalanceLine
                    value={member.net_balance}
                    getsBack={t('getsBack')}
                    owes={t('owesInTotal')}
                    settled={t('settledUp')}
                  />
                </div>

                {!member.is_me && (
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
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              className="field"
              placeholder={t('nameOrEmail')}
              autoCapitalize="words"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addMember()}
            />

            <button onClick={addMember} disabled={addingMember} className="btn btn-primary shrink-0">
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
              {expenseFormFields(draft, setDraft)}

              <button onClick={addExpense} disabled={addingExpense} className="btn btn-primary w-full">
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

            {expenses.length > 3 && (
              <div className="relative mb-4">
                <Search
                  size={18}
                  className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  className="field pl-11"
                  type="search"
                  placeholder={t('searchExpenses')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            )}

            <div className="mb-4 empty:hidden">
              <FeedbackMessage feedback={expenseListFeedback.feedback} />
            </div>

            <div className="space-y-3">
              {expenses.length === 0 && <p className="empty">{t('noExpensesYet')}</p>}
              {expenses.length > 0 && visibleExpenses.length === 0 && (
                <p className="empty">{t('nothingFound')}</p>
              )}

              {visibleExpenses.map((expense) => {
                const isEditing = editingExpenseId === expense.id;
                const myShare =
                  expense.participants.find((participant) => participant.user_id === me?.id)
                    ?.share_amount ?? 0;
                const iPaid = expense.paid_by === me?.id;

                return (
                  <div key={expense.id} className="rounded-2xl p-4 ring-1 ring-slate-200/80">
                    {isEditing ? (
                      <div className="space-y-3">
                        {expenseFormFields(editDraft, setEditDraft)}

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
                          <DateBadge iso={expense.expense_date} locale={localeByLanguage[language]} />

                          <div className="min-w-0 flex-1">
                            <h3 className="truncate font-semibold">{expense.description}</h3>
                            <p className="truncate text-sm text-slate-500">
                              {iPaid ? t('youPaid') : `${t('paidBy')} ${getMemberName(expense.paid_by)}`}{' '}
                              <Money value={expense.amount} currency={expense.currency} className="font-medium text-slate-700" />
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            {iPaid && expense.amount - myShare > 0.005 ? (
                              <>
                                <p className="text-xs text-emerald-700">{t('youLent')}</p>
                                <Money
                                  value={convert(expense.amount - myShare, expense.currency)}
                                  className="font-bold text-emerald-700"
                                />
                              </>
                            ) : !iPaid && myShare > 0 ? (
                              <>
                                <p className="text-xs text-red-600">{t('youBorrowed')}</p>
                                <Money
                                  value={convert(myShare, expense.currency)}
                                  className="font-bold text-red-600"
                                />
                              </>
                            ) : (
                              <p className="text-xs text-slate-400">{t('notInvolved')}</p>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <span className="chip">{splitTypeLabels[expense.split_type || 'equal']}</span>
                          {expense.currency !== myCurrency && (
                            <span className="chip">
                              {expense.currency} ≈ <Money value={convert(expense.amount, expense.currency)} className="ml-1" />
                            </span>
                          )}
                          {expense.repeat !== 'none' && (
                            <span className="chip gap-1 bg-sky-50 text-sky-700">
                              <Repeat size={12} />
                              {expense.repeat === 'weekly' ? t('repeatWeekly') : t('repeatMonthly')}
                            </span>
                          )}
                          {group?.categories_enabled && (
                            <span className="chip">
                              {t('category')}: {getCategoryLabel(expense.category)}
                            </span>
                          )}
                        </div>

                        {expense.notes && (
                          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                            {expense.notes}
                          </p>
                        )}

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
                                  {participant.user_name || getMemberName(participant.user_id)}
                                </span>
                                <Money
                                  value={participant.share_amount}
                                  currency={expense.currency}
                                  className="font-medium text-slate-900"
                                />
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap justify-end gap-1">
                          {expense.has_receipt && (
                            <button
                              onClick={() => openReceipt(expense)}
                              className="mr-auto inline-flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
                            >
                              <Camera size={15} />
                              {t('receipt')}
                            </button>
                          )}
                          <button
                            onClick={() => openComments(expense)}
                            className="inline-flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
                          >
                            <MessageCircle size={15} />
                            {expense.comment_count > 0 ? expense.comment_count : t('comments')}
                          </button>
                          <button
                            onClick={() => startEditingExpense(expense)}
                            disabled={confirmingAction}
                            className="inline-flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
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
                            className="inline-flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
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
              {settlements.length === 0 && <p className="empty">{t('noSettlementsYet')}</p>}

              {settlements.map((settlement) => (
                <SettlementRow
                  key={settlement.id}
                  from={settlement.from_user_name || getMemberName(settlement.from_user_id)}
                  to={settlement.to_user_name || getMemberName(settlement.to_user_id)}
                  amount={settlement.amount}
                  currency={settlement.currency}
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
            {members.some((member) => Math.abs(member.net_balance) >= 0.01) && (
              <section className="card">
                <h2 className="card-title">{t('perPersonBalances')}</h2>
                <div className="space-y-3">
                  {[...members]
                    .sort((a, b) => b.net_balance - a.net_balance)
                    .map((member) => (
                      <div key={member.id} className="flex items-center gap-3">
                        <Avatar name={member.name} size="sm" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {member.name}
                        </span>
                        <NetBalanceLine
                          value={member.net_balance}
                          getsBack={t('getsBack')}
                          owes={t('owesInTotal')}
                          settled={t('settledUp')}
                        />
                      </div>
                    ))}
                </div>
              </section>
            )}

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

          <section className="card space-y-4">
            <div>
              <label className="label">{t('groupName')}</label>
              <input
                className="field"
                value={groupNameDraft}
                onChange={(e) => setGroupNameDraft(e.target.value)}
              />
            </div>

            <Toggle
              label={t('simplifyDebts')}
              description={t('simplifyDebtsDescription')}
              checked={simplifyDebts}
              onChange={setSimplifyDebts}
            />

            <Toggle
              label={t('enableCategories')}
              description={t('expenseCategoriesDescription')}
              checked={categoriesEnabled}
              onChange={setCategoriesEnabled}
            />

            <button
              onClick={saveGroupSettings}
              disabled={savingSettings}
              className="btn btn-primary w-full sm:w-auto"
            >
              {savingSettings ? t('saving') : t('saveSettings')}
            </button>

            <div className="empty:hidden">
              <FeedbackMessage feedback={settingsFeedback.feedback} />
            </div>
          </section>

          <Link
            href="/help"
            className="card flex items-center gap-3 transition hover:bg-slate-50"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <CircleHelp size={20} />
            </span>
            <span className="flex-1 font-semibold">{t('howToUse')}</span>
            <span className="text-slate-300">›</span>
          </Link>

          <section className="card">
            <h2 className="card-title mb-2">{t('exportCsv')}</h2>
            <button
              onClick={exportCsv}
              disabled={expenses.length === 0}
              className="btn btn-secondary w-full sm:w-auto"
            >
              <Download size={18} />
              {t('exportCsv')}
            </button>
          </section>

          <section className="card">
            <h2 className="card-title mb-2">{t('groupSettings')}</h2>
            <p className="mb-5 text-sm text-slate-500">{t('manageGroupActions')}</p>

            <button
              onClick={() =>
                setConfirmAction({ type: 'delete-group', message: t('deleteGroupConfirmation') })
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

          <button onClick={handleConfirm} disabled={confirmingAction} className="btn btn-danger">
            {confirmingAction ? t('deleting') : t('confirm')}
          </button>
        </div>
      </Sheet>

      {/* Receipt photo */}
      <Sheet open={receiptView !== null} onClose={() => setReceiptView(null)}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-semibold">{t('receipt')}</h2>
          <button
            onClick={() => setReceiptView(null)}
            aria-label={t('cancel')}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>
        {receiptView && (
          // eslint-disable-next-line @next/next/no-img-element -- data URL from the API
          <img src={receiptView} alt={t('receipt')} className="w-full rounded-2xl" />
        )}
      </Sheet>

      {/* Comments */}
      <Sheet open={commentsFor !== null} onClose={() => setCommentsFor(null)}>
        <h2 className="text-xl font-semibold">{t('comments')}</h2>
        <p className="mb-4 truncate text-sm text-slate-500">{commentsFor?.description}</p>

        <div className="mb-4 max-h-80 space-y-3 overflow-y-auto">
          {comments.length === 0 && <p className="empty">{t('noComments')}</p>}

          {comments.map((comment) => (
            <div key={comment.id} className="flex items-start gap-2">
              <Avatar name={comment.user_name} size="sm" />
              <div className="min-w-0 flex-1 rounded-2xl bg-slate-50 px-3 py-2">
                <p className="text-xs font-semibold text-slate-500">
                  {comment.user_name} · {formatActivityDate(comment.created_at)}
                </p>
                <p className="text-sm whitespace-pre-wrap text-slate-800">{comment.text}</p>
              </div>
              {comment.is_mine && (
                <button
                  onClick={() => deleteComment(comment.id)}
                  aria-label={t('delete')}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:text-red-600"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            className="field"
            placeholder={t('writeComment')}
            value={commentText}
            maxLength={1000}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendComment()}
          />
          <button
            onClick={sendComment}
            disabled={sendingComment || commentText.trim().length === 0}
            aria-label={t('send')}
            className="btn btn-primary shrink-0 px-4"
          >
            <Send size={18} />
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
                  {settlementBalance.from_user_name} {t('owes')} {settlementBalance.to_user_name}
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
                    settlementMode === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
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

              <button onClick={settleBalance} disabled={recordingSettlement} className="btn btn-primary">
                {recordingSettlement ? t('recording') : t('confirmSettlement')}
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

// The add/edit expense form fields, shared by both forms.
function ExpenseFields({
  draft,
  onChange,
  members,
  categoriesEnabled,
  splitTypeLabels,
  t,
  onPhotoError,
}: {
  draft: ExpenseDraft;
  onChange: (draft: ExpenseDraft) => void;
  members: Member[];
  categoriesEnabled: boolean;
  splitTypeLabels: Record<SplitType, string>;
  t: (key: TranslationKey) => string;
  onPhotoError: (message: string) => void;
}) {
  const { currencies } = useCurrency();
  const set = (changes: Partial<ExpenseDraft>) => onChange({ ...draft, ...changes });
  const selected = new Set(draft.participantIds);
  const allSelected = members.length > 0 && members.every((member) => selected.has(member.id));
  const included = members.filter((member) => selected.has(member.id));
  const perPerson =
    draft.splitType === 'equal' && included.length > 0 && Number(draft.amount) > 0
      ? Number(draft.amount) / included.length
      : null;

  const toggle = (id: number) =>
    set({
      participantIds: selected.has(id)
        ? draft.participantIds.filter((current) => current !== id)
        : [...draft.participantIds, id],
    });

  return (
    <>
      <input
        className="field"
        placeholder={t('descriptionPlaceholder')}
        value={draft.description}
        onChange={(e) => set({ description: e.target.value })}
      />

      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
        <input
          className="field"
          placeholder={t('amount')}
          type="number"
          inputMode="decimal"
          value={draft.amount}
          onChange={(e) => set({ amount: e.target.value })}
        />
        <select
          className="field px-3"
          aria-label={t('currency')}
          value={draft.currency}
          onChange={(e) => set({ currency: e.target.value })}
        >
          {(currencies.includes(draft.currency) ? currencies : [draft.currency, ...currencies]).map(
            (code) => (
              <option key={code} value={code}>
                {code}
              </option>
            )
          )}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <input
          className="field px-3"
          type="date"
          aria-label={t('date')}
          value={draft.date}
          onChange={(e) => set({ date: e.target.value })}
        />
        <select
          className="field px-3"
          aria-label={t('repeat')}
          value={draft.repeat}
          onChange={(e) => set({ repeat: e.target.value as RepeatOption })}
        >
          <option value="none">{t('repeatNone')}</option>
          <option value="weekly">{t('repeatWeekly')}</option>
          <option value="monthly">{t('repeatMonthly')}</option>
        </select>
      </div>

      <select className="field" value={draft.paidBy} onChange={(e) => set({ paidBy: e.target.value })}>
        <option value="">{t('whoPaid')}</option>
        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.is_me ? `${member.name} (${t('you')})` : member.name}
          </option>
        ))}
      </select>

      {categoriesEnabled && (
        <div>
          <label className="label">{t('category')}</label>
          <select className="field" value={draft.category} onChange={(e) => set({ category: e.target.value })}>
            {expenseCategories.map((expenseCategory) => (
              <option key={expenseCategory.value} value={expenseCategory.value}>
                {t(expenseCategory.labelKey)}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="label mb-0">{t('splitBetween')}</label>
          <button
            type="button"
            onClick={() => set({ participantIds: allSelected ? [] : members.map((m) => m.id) })}
            className="text-sm font-semibold text-emerald-700"
          >
            {t('everyone')}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {members.map((member) => {
            const on = selected.has(member.id);

            return (
              <button
                key={member.id}
                type="button"
                onClick={() => toggle(member.id)}
                aria-pressed={on}
                className={`inline-flex items-center gap-1.5 rounded-full py-1.5 pr-3 pl-1.5 text-sm font-medium ring-1 transition ring-inset ${
                  on
                    ? 'bg-emerald-50 text-emerald-800 ring-emerald-300'
                    : 'bg-slate-50 text-slate-400 ring-slate-200'
                }`}
              >
                {on ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Check size={14} strokeWidth={3} />
                  </span>
                ) : (
                  <Avatar name={member.name} size="xs" />
                )}
                {member.name}
              </button>
            );
          })}
        </div>
        {perPerson !== null && (
          <p className="mt-2 text-sm text-slate-500">
            <Money value={perPerson} currency={draft.currency} className="font-semibold text-slate-700" /> ×{' '}
            {included.length}
          </p>
        )}
      </div>

      <div>
        <label className="label">{t('splitType')}</label>
        <SplitTypePicker
          value={draft.splitType}
          labels={splitTypeLabels}
          onChange={(splitType) => set({ splitType, splitValues: {} })}
        />
      </div>

      {draft.splitType !== 'equal' && included.length > 0 && (
        <SplitValuesEditor
          members={included}
          splitType={draft.splitType}
          currency={draft.currency}
          values={draft.splitValues}
          onChange={(splitValues) => set({ splitValues })}
        />
      )}

      <textarea
        className="field h-auto min-h-12 py-3"
        rows={2}
        placeholder={t('notes')}
        value={draft.notes}
        onChange={(e) => set({ notes: e.target.value })}
      />

      {draft.receipt ? (
        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- local photo preview */}
          <img src={draft.receipt} alt={t('receipt')} className="h-14 w-14 rounded-xl object-cover" />
          <span className="flex-1 text-sm font-medium">{t('receipt')}</span>
          <button
            type="button"
            onClick={() => set({ receipt: '' })}
            className="rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            {t('removeReceipt')}
          </button>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 p-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
          <Camera size={18} />
          {t('addReceipt')}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                set({ receipt: await compressImage(file) });
              } catch {
                onPhotoError(t('photoTooLarge'));
              }
            }}
          />
        </label>
      )}
    </>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl bg-slate-50 p-4">
      <span>
        <span className="block font-medium">{label}</span>
        <span className="mt-1 block text-sm leading-relaxed text-slate-500">{description}</span>
      </span>
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-emerald-600 after:absolute after:top-1 after:left-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

function DateBadge({ iso, locale }: { iso: string; locale: string }) {
  const date = new Date(iso);
  const valid = !Number.isNaN(date.getTime());

  return (
    <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl bg-emerald-50 leading-none text-emerald-800">
      {valid ? (
        <>
          <span className="text-[10px] font-semibold uppercase">
            {date.toLocaleDateString(locale, { month: 'short' }).replace('.', '')}
          </span>
          <span className="mt-0.5 text-base font-bold">{date.getDate()}</span>
        </>
      ) : (
        <Receipt size={18} />
      )}
    </span>
  );
}

function NetBalanceLine({
  value,
  getsBack,
  owes,
  settled,
}: {
  value: number;
  getsBack: string;
  owes: string;
  settled: string;
}) {
  if (Math.abs(value) < 0.01) {
    return <span className="text-sm text-slate-400">{settled}</span>;
  }

  return value > 0 ? (
    <span className="text-sm text-emerald-700">
      {getsBack} <Money value={value} className="font-semibold" />
    </span>
  ) : (
    <span className="text-sm text-red-600">
      {owes} <Money value={-value} className="font-semibold" />
    </span>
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
          <span className="font-semibold text-slate-900">{balance.from_user_name}</span> {owesLabel}{' '}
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
  currency,
  paidLabel,
}: {
  from: string;
  to: string;
  amount: number;
  currency: string;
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
      <Money value={amount} currency={currency} className="font-semibold text-emerald-700" />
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
            value === option ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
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
  currency,
  values,
  onChange,
}: {
  members: Member[];
  splitType: SplitType;
  currency: string;
  values: Record<number, string>;
  onChange: (values: Record<number, string>) => void;
}) {
  const total = members.reduce((sum, member) => sum + Number(values[member.id] || 0), 0);

  return (
    <div className="space-y-2 rounded-2xl bg-slate-50 p-3">
      {members.map((member) => (
        <div key={member.id} className="flex items-center gap-3">
          <Avatar name={member.name} size="sm" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{member.name}</span>
          <div className="relative w-32">
            <input
              className="field h-10 rounded-xl bg-white pr-12 text-right"
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={values[member.id] || ''}
              onChange={(e) => onChange({ ...values, [member.id]: e.target.value })}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-400">
              {splitType === 'percentage' ? '%' : currency}
            </span>
          </div>
        </div>
      ))}
      <p className="pt-1 text-right text-xs font-medium text-slate-500 tabular-nums">
        Σ {formatMoney(total)} {splitType === 'percentage' ? '%' : currency}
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
