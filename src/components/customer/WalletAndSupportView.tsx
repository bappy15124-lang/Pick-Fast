import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  ChevronDown,
  HelpCircle,
  MessageSquare,
  Plus,
  Send,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { clampString, extractDate, formatCurrency, formatDhakaDateTime, generateSafeId, roundCurrency } from '../../lib/validation';
import {
  Complaint,
  Order,
  SupportMessage,
  SupportTicket,
  WalletTransaction,
} from '../../types/domain';
import { PrimaryButton } from '../ui/DesignSystem';

interface WalletAndSupportViewProps {
  userRole: 'customer' | 'rider';
  orders?: Order[];
}

const FAQS = [
  {
    q: 'Which areas in Bangladesh does PICE FAST serve right now?',
    a: 'We initially operate across Alamdanga Upazila in Chuadanga District (Pourashava, Station Road, College Para, Bus Stand, Bazar Road, and High School Para). New upazilas will be added by Admin.',
  },
  {
    q: 'What payment methods are accepted?',
    a: 'Cash on Delivery (COD) is the primary initial method across Alamdanga, alongside in-app PICE Wallet balance.',
  },
  {
    q: 'When can I cancel an order?',
    a: 'You can cancel immediately with one tap while the order status is "Placed". Once confirmed or preparing, you can submit a Cancellation Request.',
  },
  {
    q: 'How are delivery charges calculated?',
    a: 'Delivery fees are calculated transparently using Admin-configured Alamdanga delivery zones and free-delivery thresholds — no paid GPS/map routing required.',
  },
];

export function WalletAndSupportView({ userRole, orders = [] }: WalletAndSupportViewProps) {
  const { user, privateInfo } = useAuth();
  const [subTab, setSubTab] = useState<'tickets' | 'complaints' | 'faq'>('tickets');
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);

  const [topUpAmount, setTopUpAmount] = useState('500');
  const [toppingUp, setToppingUp] = useState(false);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('order_issue');
  const [initialBody, setInitialBody] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Complaint state
  const [complaintOrderId, setComplaintOrderId] = useState('');
  const [complaintTarget, setComplaintTarget] = useState<Complaint['targetType']>('food_quality');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintDesc, setComplaintDesc] = useState('');
  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!uid) return;
    const txQuery = query(
      collection(db, 'wallet_transactions'),
      where('userId', '==', uid),
      limit(30)
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<WalletTransaction, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wallet_transactions')
    );

    const ticketQuery = query(
      collection(db, 'support_tickets'),
      where('userId', '==', uid),
      limit(25)
    );
    const unsubTickets = onSnapshot(
      ticketQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<SupportTicket, 'id'>),
            id: d.id,
          }))
          .sort((a, b) => {
            const ta = extractDate(a.updatedAt)?.getTime() ?? 0;
            const tb = extractDate(b.updatedAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setTickets(list);
        if (!selectedTicketId && list.length > 0) {
          setSelectedTicketId(list[0].id);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'support_tickets')
    );

    const compQuery = query(
      collection(db, 'complaints'),
      where('userId', '==', uid),
      limit(25)
    );
    const unsubComp = onSnapshot(
      compQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<Complaint, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = extractDate(a.createdAt)?.getTime() ?? 0;
            const tb = extractDate(b.createdAt)?.getTime() ?? 0;
            return tb - ta;
          });
        setComplaints(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'complaints')
    );

    return () => {
      unsubTx();
      unsubTickets();
      unsubComp();
    };
  }, [uid]);

  useEffect(() => {
    if (!selectedTicketId) {
      setMessages([]);
      return;
    }
    const msgPath = `support_tickets/${selectedTicketId}/messages`;
    const unsub = onSnapshot(
      query(collection(db, msgPath), orderBy('createdAt', 'asc'), limit(50)),
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({ ...(d.data() as Omit<SupportMessage, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, msgPath)
    );
    return unsub;
  }, [selectedTicketId]);

  const handleTopUp = async () => {
    if (!uid || !privateInfo) return;
    const amount = Number(topUpAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10000) return;
    setToppingUp(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid, 'private', 'profile'), {
        walletBalance: roundCurrency(privateInfo.walletBalance + amount),
        updatedAt: serverTimestamp(),
      });
      const txId = generateSafeId('tx');
      batch.set(doc(db, 'wallet_transactions', txId), {
        userId: uid,
        type: 'credit',
        amount: roundCurrency(amount),
        description: 'In-app PICE Wallet top-up',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/private/profile`);
    } finally {
      setToppingUp(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || subject.trim().length < 3 || initialBody.trim().length < 1) return;
    setCreatingTicket(true);
    const ticketId = generateSafeId('tkt');
    const msgId = generateSafeId('msg');
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'support_tickets', ticketId), {
        userId: uid,
        userRole,
        subject: clampString(subject, 120),
        category,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'support_tickets', ticketId, 'messages', msgId), {
        ticketId,
        senderId: uid,
        senderRole: userRole,
        body: clampString(initialBody, 1000),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setSubject('');
      setInitialBody('');
      setSelectedTicketId(ticketId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `support_tickets/${ticketId}`);
    } finally {
      setCreatingTicket(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !selectedTicketId || !replyText.trim()) return;
    setSendingReply(true);
    const msgId = generateSafeId('msg');
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'support_tickets', selectedTicketId, 'messages', msgId), {
        ticketId: selectedTicketId,
        senderId: uid,
        senderRole: userRole,
        body: clampString(replyText, 1000),
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'support_tickets', selectedTicketId), {
        status: 'open',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `support_tickets/${selectedTicketId}/messages`);
    } finally {
      setSendingReply(false);
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || complaintSubject.trim().length < 3 || complaintDesc.trim().length < 5) return;
    setSubmittingComplaint(true);
    try {
      const payload: Record<string, unknown> = {
        userId: uid,
        targetType: complaintTarget,
        subject: clampString(complaintSubject, 120),
        description: clampString(complaintDesc, 800),
        status: 'submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (complaintOrderId) payload.orderId = complaintOrderId;
      await addDoc(collection(db, 'complaints'), payload);
      setComplaintSubject('');
      setComplaintDesc('');
      setComplaintOrderId('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'complaints');
    } finally {
      setSubmittingComplaint(false);
    }
  };

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) ?? null;

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left: Wallet & Ledger */}
      <div className="lg:col-span-5 space-y-5">
        {userRole === 'customer' && (
          <div className="bg-gradient-to-br from-[#E9232E] to-[#D71920] text-white rounded-3xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs text-white/90 font-semibold">
              <Wallet className="w-4 h-4 text-[#FF8A24]" />
              <span>PICE Wallet Balance (BDT)</span>
            </div>
            <p className="text-3xl font-extrabold font-mono-nums">
              {formatCurrency(privateInfo?.walletBalance ?? 0)}
            </p>
            <div className="flex items-center gap-2 pt-2">
              <select
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-white/15 border border-white/25 text-sm text-white font-mono-nums focus:outline-none"
              >
                <option value="200" className="text-[#171717]">
                  +৳ 200
                </option>
                <option value="500" className="text-[#171717]">
                  +৳ 500
                </option>
                <option value="1000" className="text-[#171717]">
                  +৳ 1,000
                </option>
                <option value="2000" className="text-[#171717]">
                  +৳ 2,000
                </option>
              </select>
              <button
                type="button"
                disabled={toppingUp}
                onClick={() => void handleTopUp()}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#FF8A24] hover:bg-[#f07b16] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                {toppingUp ? 'Adding...' : 'Add Funds'}
              </button>
            </div>
          </div>
        )}

        <div className="bg-white border border-[#F0DCDC] rounded-3xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-[#F0DCDC]">
            <h3 className="font-display text-base font-bold text-[#171717]">Recent Transactions</h3>
          </div>
          {transactions.length === 0 ? (
            <p className="p-6 text-xs text-[#777777] text-center">
              No wallet transactions recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F0DCDC] max-h-80 overflow-y-auto">
              {transactions.map((tx) => (
                <div key={tx.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#171717] truncate">{tx.description}</p>
                    <p className="text-[11px] text-[#777777] capitalize">
                      {tx.type.replace('_', ' ')} · {formatDhakaDateTime(tx.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold font-mono-nums shrink-0 ${
                      tx.type === 'debit' ? 'text-[#E9232E]' : 'text-[#16A34A]'
                    }`}
                  >
                    {tx.type === 'debit' ? '-' : '+'}
                    {formatCurrency(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Support Tickets, Complaints & FAQ */}
      <div className="lg:col-span-7 space-y-5">
        <div className="inline-flex bg-white border border-[#F0DCDC] rounded-2xl p-1 shadow-xs">
          {(
            [
              { id: 'tickets', label: 'Support Chat', icon: MessageSquare },
              { id: 'complaints', label: 'Complaints', icon: AlertCircle },
              { id: 'faq', label: 'Help & FAQs', icon: HelpCircle },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  subTab === t.id ? 'bg-[#E9232E] text-white' : 'text-[#777777]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {subTab === 'tickets' && (
          <>
            <form
              onSubmit={(e) => void handleCreateTicket(e)}
              className="bg-white border border-[#F0DCDC] rounded-3xl p-5 sm:p-6 space-y-3.5 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-[#E9232E]" />
                <h3 className="font-display text-base font-bold text-[#171717]">
                  24/7 PICE FAST Support
                </h3>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ticket subject..."
                  className="sm:col-span-2 min-h-[44px] px-3.5 border border-[#F0DCDC] rounded-xl text-sm text-[#171717]"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                  className="min-h-[44px] px-3 border border-[#F0DCDC] rounded-xl text-sm bg-white text-[#171717]"
                >
                  <option value="order_issue">Order Issue</option>
                  <option value="delivery_delay">Delivery Delay</option>
                  <option value="payment">Payment / Wallet</option>
                  <option value="account">Account</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <textarea
                required
                rows={2}
                maxLength={1000}
                value={initialBody}
                onChange={(e) => setInitialBody(e.target.value)}
                placeholder="Describe how our Alamdanga support team can help..."
                className="w-full p-3.5 border border-[#F0DCDC] rounded-xl text-sm text-[#171717]"
              />

              <PrimaryButton type="submit" loading={creatingTicket} className="min-h-[44px]">
                {creatingTicket ? 'Submitting...' : 'Open Support Ticket'}
              </PrimaryButton>
            </form>

            <div className="bg-white border border-[#F0DCDC] rounded-3xl overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 border-b border-[#F0DCDC] flex items-center justify-between gap-3">
                <h4 className="font-display text-sm font-bold text-[#171717]">Your Support Tickets</h4>
                {tickets.length > 0 && (
                  <select
                    value={selectedTicketId ?? ''}
                    onChange={(e) => setSelectedTicketId(e.target.value)}
                    className="min-h-[38px] px-2.5 border border-[#F0DCDC] rounded-lg text-xs bg-white max-w-[220px]"
                  >
                    {tickets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.subject} ({t.status})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {!activeTicket ? (
                <p className="p-6 text-xs text-[#777777] text-center">No support tickets opened yet.</p>
              ) : (
                <div className="p-5 space-y-4">
                  <div className="space-y-2.5 max-h-60 overflow-y-auto">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-2xl text-xs max-w-[85%] ${
                          m.senderId === uid
                            ? 'ml-auto bg-[#FFF8F8] border border-[#F0DCDC] text-[#171717]'
                            : 'bg-slate-100 text-[#171717]'
                        }`}
                      >
                        <p className="font-bold text-[11px] text-[#E9232E] capitalize mb-1">
                          {m.senderRole}
                        </p>
                        <p className="leading-relaxed">{m.body}</p>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={(e) => void handleSendReply(e)} className="flex gap-2">
                    <input
                      type="text"
                      maxLength={1000}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a follow-up message..."
                      className="flex-1 min-h-[44px] px-3.5 border border-[#F0DCDC] rounded-xl text-sm"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="min-h-[44px] px-4 rounded-xl bg-[#E9232E] hover:bg-[#D71920] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send
                    </button>
                  </form>
                </div>
              )}
            </div>
          </>
        )}

        {subTab === 'complaints' && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleSubmitComplaint(e)}
              className="bg-white border border-[#F0DCDC] rounded-3xl p-5 sm:p-6 space-y-3.5 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-[#E9232E]" />
                <h3 className="font-display text-base font-bold text-[#171717]">
                  File a Formal Complaint
                </h3>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <select
                  value={complaintTarget}
                  onChange={(e) => setComplaintTarget(e.target.value as Complaint['targetType'])}
                  className="min-h-[44px] px-3 border border-[#F0DCDC] rounded-xl text-xs bg-white font-semibold"
                >
                  <option value="food_quality">Food Quality Issue</option>
                  <option value="missing_item">Missing / Wrong Item</option>
                  <option value="late_delivery">Late Delivery</option>
                  <option value="rider_behavior">Rider Conduct</option>
                  <option value="app_issue">App / Billing Issue</option>
                </select>

                <select
                  value={complaintOrderId}
                  onChange={(e) => setComplaintOrderId(e.target.value)}
                  className="min-h-[44px] px-3 border border-[#F0DCDC] rounded-xl text-xs bg-white"
                >
                  <option value="">General (No specific order)</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} · {o.restaurantName}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={complaintSubject}
                onChange={(e) => setComplaintSubject(e.target.value)}
                placeholder="Complaint title..."
                className="w-full min-h-[44px] px-3.5 border border-[#F0DCDC] rounded-xl text-sm"
              />

              <textarea
                required
                minLength={5}
                maxLength={800}
                rows={3}
                value={complaintDesc}
                onChange={(e) => setComplaintDesc(e.target.value)}
                placeholder="Explain what happened..."
                className="w-full p-3.5 border border-[#F0DCDC] rounded-xl text-sm"
              />

              <PrimaryButton type="submit" loading={submittingComplaint}>
                {submittingComplaint ? 'Submitting...' : 'Submit Complaint'}
              </PrimaryButton>
            </form>

            <div className="bg-white border border-[#F0DCDC] rounded-3xl overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-[#F0DCDC]">
                <h4 className="font-display text-sm font-bold text-[#171717]">
                  Submitted Complaints ({complaints.length})
                </h4>
              </div>
              {complaints.length === 0 ? (
                <p className="p-6 text-xs text-[#777777] text-center">No complaints filed.</p>
              ) : (
                <div className="divide-y divide-[#F0DCDC]">
                  {complaints.map((c) => (
                    <div key={c.id} className="p-4 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#171717]">{c.subject}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#FFF8F8] border border-[#F0DCDC] text-[#E9232E] font-bold capitalize">
                          {c.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-[#777777]">{c.description}</p>
                      <p className="text-[11px] text-[#777777]/80 capitalize">
                        {c.targetType.replace('_', ' ')} · {formatDhakaDateTime(c.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === 'faq' && (
          <div className="bg-white border border-[#F0DCDC] rounded-3xl p-5 space-y-3 shadow-sm">
            <h3 className="font-display text-base font-bold text-[#171717]">
              Frequently Asked Questions (Bangladesh / Alamdanga)
            </h3>
            <div className="space-y-2">
              {FAQS.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={item.q} className="border border-[#F0DCDC] rounded-2xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      className="w-full px-4 py-3 text-left text-xs sm:text-sm font-bold text-[#171717] flex items-center justify-between gap-3 bg-[#FFF8F8]/60 cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#E9232E] shrink-0 transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <div className="px-4 py-3 text-xs text-[#777777] leading-relaxed bg-white">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
