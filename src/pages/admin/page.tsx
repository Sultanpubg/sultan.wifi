
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { clientService, operationService, notificationService, Client, Operation } from '@/lib/supabase';

interface Notification {
  id: string;
  message: string;
  type: 'success' | 'error';
}

interface ClientNotification {
  id: string;
  clientId: string;
  message: string;
  type: 'success' | 'error';
  timestamp: number;
  read: boolean;
}

export default function AdminDashboard() {
  const [clients, setClients] = useState<Client[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activeTab, setActiveTab] = useState('clients');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [editingCard, setEditingCard] = useState<{clientId: string, cardIndex: number, cardValue: string} | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // نماذج إضافة العملاء
  const [newClient, setNewClient] = useState({
    username: '',
    password: '',
    balance: 0,
  });

  // نماذج إضافة الرصيد
  const [balanceForm, setBalanceForm] = useState({
    clientId: '',
    amount: 0,
  });

  // نماذج إضافة الكروت
  const [cardsForm, setCardsForm] = useState({
    clientId: '',
    cards: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [clientsData, operationsData] = await Promise.all([
        clientService.getAll(),
        operationService.getAll()
      ]);
      
      setClients(clientsData || []);
      setOperations(operationsData || []);
    } catch (error) {
      console.error('خطأ في تحميل البيانات:', error);
      showNotification('خطأ في تحميل البيانات من قاعدة البيانات', 'error');
    } finally {
      setLoading(false);
    }
  };

  const showNotification = (message: string, type: 'success' | 'error') => {
    const id = Date.now().toString();
    const notification = { id, message, type };
    setNotifications(prev => [...prev, notification]);
    
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  };

  const addClientNotification = async (clientId: string, message: string, type: 'success' | 'error') => {
    try {
      await notificationService.create({
        client_id: clientId,
        message,
        type,
        read: false
      });
    } catch (error) {
      console.error('خطأ في إضافة الإشعار:', error);
    }
  };

  const handleAddClient = async () => {
    if (!newClient.username || !newClient.password) {
      showNotification('يرجى ملء جميع الحقول المطلوبة', 'error');
      return;
    }

    // التحقق من عدم تكرار اسم المستخدم
    const existingClient = await clientService.findByUsername(newClient.username);
    if (existingClient) {
      showNotification('اسم المستخدم موجود بالفعل', 'error');
      return;
    }

    setLoading(true);
    try {
      const client = await clientService.create({
        username: newClient.username,
        password: newClient.password,
        balance: newClient.balance,
        cards: []
      });

      setClients(prev => [client, ...prev]);
      setNewClient({ username: '', password: '', balance: 0 });
      showNotification('تم إضافة العميل بنجاح', 'success');
    } catch (error) {
      console.error('خطأ في إضافة العميل:', error);
      showNotification('خطأ في إضافة العميل', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAddBalance = async () => {
    if (!balanceForm.clientId || balanceForm.amount <= 0) {
      showNotification('يرجى اختيار عميل وإدخال مبلغ صحيح', 'error');
      return;
    }

    setLoading(true);
    try {
      const selectedClient = clients.find(c => c.id === balanceForm.clientId);
      if (!selectedClient) {
        showNotification('العميل غير موجود', 'error');
        return;
      }

      const newBalance = selectedClient.balance + balanceForm.amount;
      
      // تحديث رصيد العميل
      const updatedClient = await clientService.updateBalance(balanceForm.clientId, newBalance);
      
      // تحديث قائمة العملاء
      setClients(prev => prev.map(client => 
        client.id === balanceForm.clientId ? updatedClient : client
      ));

      // إضافة العملية إلى السجل
      await operationService.create({
        client_id: balanceForm.clientId,
        client_username: selectedClient.username,
        type: 'balance_add',
        amount: balanceForm.amount
      });

      // إضافة إشعار للعميل
      await addClientNotification(
        balanceForm.clientId, 
        `تم إضافة ${balanceForm.amount.toLocaleString()} ريال إلى رصيدك`, 
        'success'
      );

      // تحديث قائمة العمليات
      await loadData();

      setBalanceForm({ clientId: '', amount: 0 });
      showNotification('تم إضافة الرصيد بنجاح', 'success');
    } catch (error) {
      console.error('خطأ في إضافة الرصيد:', error);
      showNotification('خطأ في إضافة الرصيد', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAddCards = async () => {
    if (!cardsForm.clientId || !cardsForm.cards.trim()) {
      showNotification('يرجى اختيار عميل وإدخال الكروت', 'error');
      return;
    }

    const newCards = cardsForm.cards.split('\n').map(card => card.trim()).filter(card => card);
    
    // التحقق من عدم تكرار الكروت
    const allExistingCards = clients.flatMap(client => client.cards);
    const duplicateCards = newCards.filter(card => allExistingCards.includes(card));
    
    if (duplicateCards.length > 0) {
      showNotification(`الكروت التالية مكررة: ${duplicateCards.join(', ')}`, 'error');
      return;
    }

    setLoading(true);
    try {
      const selectedClient = clients.find(c => c.id === cardsForm.clientId);
      if (!selectedClient) {
        showNotification('العميل غير موجود', 'error');
        return;
      }

      const updatedCards = [...selectedClient.cards, ...newCards];
      const updatedClient = await clientService.updateCards(cardsForm.clientId, updatedCards);

      setClients(prev => prev.map(client => 
        client.id === cardsForm.clientId ? updatedClient : client
      ));

      setCardsForm({ clientId: '', cards: '' });
      showNotification(`تم إضافة ${newCards.length} كرت بنجاح`, 'success');
    } catch (error) {
      console.error('خطأ في إضافة الكروت:', error);
      showNotification('خطأ في إضافة الكروت', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleEditCard = async (clientId: string, cardIndex: number, newValue: string) => {
    // التحقق من عدم تكرار الكرت الجديد
    const allExistingCards = clients.flatMap(client => 
      client.id === clientId 
        ? client.cards.filter((_, index) => index !== cardIndex)
        : client.cards
    );
    
    if (allExistingCards.includes(newValue)) {
      showNotification('هذا الكرت موجود بالفعل', 'error');
      return;
    }

    setLoading(true);
    try {
      const selectedClient = clients.find(c => c.id === clientId);
      if (!selectedClient) {
        showNotification('العميل غير موجود', 'error');
        return;
      }

      const updatedCards = [...selectedClient.cards];
      updatedCards[cardIndex] = newValue;
      
      const updatedClient = await clientService.updateCards(clientId, updatedCards);

      setClients(prev => prev.map(client => 
        client.id === clientId ? updatedClient : client
      ));

      setEditingCard(null);
      showNotification('تم تعديل الكرت بنجاح', 'success');
    } catch (error) {
      console.error('خطأ في تعديل الكرت:', error);
      showNotification('خطأ في تعديل الكرت', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCard = async (clientId: string, cardIndex: number) => {
    setLoading(true);
    try {
      const selectedClient = clients.find(c => c.id === clientId);
      if (!selectedClient) {
        showNotification('العميل غير موجود', 'error');
        return;
      }

      const updatedCards = selectedClient.cards.filter((_, index) => index !== cardIndex);
      const updatedClient = await clientService.updateCards(clientId, updatedCards);

      setClients(prev => prev.map(client => 
        client.id === clientId ? updatedClient : client
      ));

      showNotification('تم حذف الكرت بنجاح', 'success');
    } catch (error) {
      console.error('خطأ في حذف الكرت:', error);
      showNotification('خطأ في حذف الكرت', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAll = () => {
    if (activeTab === 'clients') {
      const filteredClients = clients.filter(client => 
        client.username.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setSelectedItems(selectedItems.length === filteredClients.length ? [] : filteredClients.map(c => c.id));
    } else if (activeTab === 'operations') {
      const filteredOperations = operations.filter(op => 
        op.client_username.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setSelectedItems(selectedItems.length === filteredOperations.length ? [] : filteredOperations.map(o => o.id));
    }
  };

  const handleDeleteOperation = async (operationId: string) => {
    setLoading(true);
    try {
      await operationService.delete(operationId);
      setOperations(prev => prev.filter(op => op.id !== operationId));
      showNotification('تم حذف العملية بنجاح', 'success');
    } catch (error) {
      console.error('خطأ في حذف العملية:', error);
      showNotification('خطأ في حذف العملية', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('userType');
    localStorage.removeItem('username');
    navigate('/');
  };

  const filteredClients = clients.filter(client => 
    client.username.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredOperations = operations.filter(operation => 
    operation.client_username.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading && clients.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <i className="ri-loader-4-line animate-spin text-4xl text-blue-600 mb-4"></i>
          <p className="text-gray-600">جاري تحميل البيانات...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 to-indigo-100">
      {/* شريط التنقل العلوي */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-6xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-xl font-bold text-gray-800" style={{ fontFamily: '"Pacifico", serif' }}>
            لوحة تحكم شبكة سلطان نت
          </h1>
          <button
            onClick={handleLogout}
            className="text-red-600 hover:text-red-700 font-medium"
          >
            <i className="ri-logout-box-line ml-1"></i>
            تسجيل الخروج
          </button>
        </div>
      </div>

      {/* الإشعارات */}
      <div className="fixed top-20 left-4 right-4 z-50 space-y-2">
        {notifications.map(notification => (
          <div
            key={notification.id}
            className={`p-4 rounded-lg shadow-lg ${
              notification.type === 'success' 
                ? 'bg-green-500 text-white' 
                : 'bg-red-500 text-white'
            }`}
          >
            {notification.message}
          </div>
        ))}
      </div>

      {/* مؤشر التحميل */}
      {loading && (
        <div className="fixed top-20 left-1/2 transform -translate-x-1/2 z-50">
          <div className="bg-blue-500 text-white px-4 py-2 rounded-lg shadow-lg flex items-center">
            <i className="ri-loader-4-line animate-spin ml-2"></i>
            جاري المعالجة...
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
          <div className="border-b border-gray-200 bg-gray-50">
            <nav className="flex overflow-x-auto">
              {[
                { id: 'clients', label: 'العملاء', icon: 'ri-user-line', color: 'blue' },
                { id: 'add-client', label: 'إضافة عميل', icon: 'ri-user-add-line', color: 'green' },
                { id: 'add-balance', label: 'إضافة رصيد', icon: 'ri-wallet-line', color: 'emerald' },
                { id: 'add-cards', label: 'إضافة كروت', icon: 'ri-bank-card-line', color: 'purple' },
                { id: 'operations', label: 'سجل العمليات', icon: 'ri-history-line', color: 'orange' },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-shrink-0 px-6 py-4 text-sm font-semibold border-b-3 transition-all duration-200 ${
                    activeTab === tab.id
                      ? `border-${tab.color}-500 text-${tab.color}-600 bg-white shadow-sm`
                      : 'border-transparent text-gray-600 hover:text-gray-800 hover:bg-gray-100'
                  }`}
                >
                  <i className={`${tab.icon} ml-2 text-lg`}></i>
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-8">
            {/* تبويب العملاء */}
            {activeTab === 'clients' && (
              <div>
                <div className="flex justify-between items-center mb-8">
                  <h2 className="text-2xl font-bold text-gray-800">إدارة العملاء</h2>
                  <div className="flex gap-3">
                    <input
                      type="text"
                      placeholder="البحث عن عميل..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <button
                      onClick={handleSelectAll}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium"
                    >
                      {selectedItems.length === filteredClients.length ? 'إلغاء التحديد' : 'تحديد الكل'}
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto bg-white rounded-xl border border-gray-200">
                  <table className="w-full table-auto">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-200">
                        <th className="px-6 py-4 text-right">
                          <input
                            type="checkbox"
                            checked={selectedItems.length === filteredClients.length && filteredClients.length > 0}
                            onChange={handleSelectAll}
                            className="rounded"
                          />
                        </th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">اسم المستخدم</th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">الرصيد</th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">عدد الكروت</th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">تاريخ الإنشاء</th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">إدارة الكروت</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredClients.map(client => (
                        <tr key={client.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="px-6 py-4">
                            <input
                              type="checkbox"
                              checked={selectedItems.includes(client.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedItems([...selectedItems, client.id]);
                                } else {
                                  setSelectedItems(selectedItems.filter(id => id !== client.id));
                                }
                              }}
                              className="rounded"
                            />
                          </td>
                          <td className="px-6 py-4 font-semibold text-gray-800">{client.username}</td>
                          <td className="px-6 py-4 text-green-600 font-bold">{client.balance.toLocaleString()} ريال</td>
                          <td className="px-6 py-4 text-blue-600 font-bold">{client.cards.length}</td>
                          <td className="px-6 py-4 text-gray-600">{new Date(client.created_at).toLocaleDateString('ar-SA')}</td>
                          <td className="px-6 py-4">
                            <div className="space-y-2 max-h-32 overflow-y-auto">
                              {client.cards.map((card, index) => (
                                <div key={index} className="flex items-center gap-2 bg-gray-50 rounded-lg p-2">
                                  {editingCard?.clientId === client.id && editingCard?.cardIndex === index ? (
                                    <div className="flex items-center gap-2 flex-1">
                                      <input
                                        type="text"
                                        value={editingCard.cardValue}
                                        onChange={(e) => setEditingCard({...editingCard, cardValue: e.target.value})}
                                        className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm"
                                      />
                                      <button
                                        onClick={() => handleEditCard(client.id, index, editingCard.cardValue)}
                                        className="text-green-600 hover:text-green-700 p-1"
                                        title="حفظ"
                                      >
                                        <i className="ri-check-line"></i>
                                      </button>
                                      <button
                                        onClick={() => setEditingCard(null)}
                                        className="text-gray-600 hover:text-gray-700 p-1"
                                        title="إلغاء"
                                      >
                                        <i className="ri-close-line"></i>
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-2 flex-1">
                                      <span className="font-mono text-sm flex-1">{card}</span>
                                      <button
                                        onClick={() => setEditingCard({clientId: client.id, cardIndex: index, cardValue: card})}
                                        className="text-blue-600 hover:text-blue-700 p-1"
                                        title="تعديل"
                                      >
                                        <i className="ri-edit-line"></i>
                                      </button>
                                      <button
                                        onClick={() => handleDeleteCard(client.id, index)}
                                        className="text-red-600 hover:text-red-700 p-1"
                                        title="حذف"
                                      >
                                        <i className="ri-delete-bin-line"></i>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                              {client.cards.length === 0 && (
                                <p className="text-gray-500 text-sm">لا توجد كروت</p>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* تبويب إضافة عميل */}
            {activeTab === 'add-client' && (
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-8 text-center">إضافة عميل جديد</h2>
                <div className="max-w-lg mx-auto bg-gray-50 rounded-2xl p-8">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">اسم المستخدم</label>
                      <input
                        type="text"
                        value={newClient.username}
                        onChange={(e) => setNewClient({...newClient, username: e.target.value})}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent text-right"
                        placeholder="أدخل اسم المستخدم"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">كلمة المرور</label>
                      <input
                        type="password"
                        value={newClient.password}
                        onChange={(e) => setNewClient({...newClient, password: e.target.value})}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border.transparent text-right"
                        placeholder="أدخل كلمة المرور"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">الرصيد الابتدائي</label>
                      <input
                        type="number"
                        value={newClient.balance}
                        onChange={(e) => setNewClient({...newClient, balance: Number(e.target.value)})}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border.transparent text-right"
                        placeholder="0"
                      />
                    </div>
                    <button
                      onClick={handleAddClient}
                      disabled={loading}
                      className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-semibold py-4 px-6 rounded-xl transition duration-200 shadow-lg"
                    >
                      <i className="ri-user-add-line ml-2"></i>
                      {loading ? 'جاري الإضافة...' : 'إضافة العميل'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* تبويب إضافة رصيد */}
            {activeTab === 'add-balance' && (
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-8 text-center">إضافة رصيد للعميل</h2>
                <div className="max-w-lg mx-auto bg-gray-50 rounded-2xl p-8">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">البحث واختيار العميل</label>
                      <input
                        type="text"
                        placeholder="البحث عن عميل..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border.transparent mb-3"
                      />
                      <select
                        value={balanceForm.clientId}
                        onChange={(e) => setBalanceForm({...balanceForm, clientId: e.target.value})}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border.transparent"
                      >
                        <option value="">اختر العميل</option>
                        {filteredClients.map(client => (
                          <option key={client.id} value={client.id}>
                            {client.username} - الرصيد الحالي: {client.balance.toLocaleString()} ريال
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">المبلغ (ريال يمني)</label>
                      <input
                        type="number"
                        value={balanceForm.amount}
                        onChange={(e) => setBalanceForm({...balanceForm, amount: Number(e.target.value)})}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border.transparent text-right"
                        placeholder="أدخل المبلغ"
                      />
                    </div>
                    <button
                      onClick={handleAddBalance}
                      disabled={loading}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white font-semibold py-4 px-6 rounded-xl transition duration-200 shadow-lg"
                    >
                      <i className="ri-wallet-line ml-2"></i>
                      {loading ? 'جاري الإضافة...' : 'إضافة الرصيد'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* تبويب إضافة كروت */}
            {activeTab === 'add-cards' && (
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-8 text-center">إضافة كروت للعميل</h2>
                <div className="max-w-lg mx-auto bg-gray-50 rounded-2xl p-8">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">البحث واختيار العميل</label>
                      <input
                        type="text"
                        placeholder="البحث عن عميل..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border.transparent mb-3"
                      />
                      <select
                        value={cardsForm.clientId}
                        onChange={(e) => setCardsForm({...cardsForm, clientId: e.target.value})}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border.transparent"
                      >
                        <option value="">اختر العميل</option>
                        {filteredClients.map(client => (
                          <option key={client.id} value={client.id}>
                            {client.username} - الكروت الحالية: {client.cards.length}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">الكروت (كل كرت في سطر منفصل)</label>
                      <textarea
                        value={cardsForm.cards}
                        onChange={(e) => setCardsForm({...cardsForm, cards: e.target.value})}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border.transparent text-right"
                        rows={6}
                        placeholder="أدخل الكروت، كل كرت في سطر منفصل"
                      />
                    </div>
                    <div className="bg-yellow-100 border border-yellow-300 rounded-xl p-4">
                      <p className="text-sm text-yellow-800 font-medium">
                        <i className="ri-information-line ml-1"></i>
                        سيتم التحقق من عدم تكرار الكروت تلقائياً
                      </p>
                    </div>
                    <button
                      onClick={handleAddCards}
                      disabled={loading}
                      className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-semibold py-4 px-6 rounded-xl transition duration-200 shadow-lg"
                    >
                      <i className="ri-bank-card-line ml-2"></i>
                      {loading ? 'جاري الإضافة...' : 'إضافة الكروت'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* تبويب سجل العمليات */}
            {activeTab === 'operations' && (
              <div>
                <div className="flex justify-between items-center mb-8">
                  <h2 className="text-2xl font-bold text-gray-800">سجل العمليات</h2>
                  <div className="flex gap-3">
                    <input
                      type="text"
                      placeholder="البحث في العمليات..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border.transparent"
                    />
                    <button
                      onClick={handleSelectAll}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium"
                    >
                      {selectedItems.length === filteredOperations.length ? 'إلغاء التحديد' : 'تحديد الكل'}
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto bg-white rounded-xl border border-gray-200">
                  <table className="w-full table-auto">
                    <thead>
                      <tr className="bg-orange-50 border-b border-gray-200">
                        <th className="px-6 py-4 text-right">
                          <input
                            type="checkbox"
                            checked={selectedItems.length === filteredOperations.length && filteredOperations.length > 0}
                            onChange={handleSelectAll}
                            className="rounded"
                          />
                        </th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">العميل</th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">نوع العملية</th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">المبلغ</th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">التاريخ</th>
                        <th className="px-6 py-4 text-right font-semibold text-gray-700">الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOperations.map(operation => (
                        <tr key={operation.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="px-6 py-4">
                            <input
                              type="checkbox"
                              checked={selectedItems.includes(operation.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedItems([...selectedItems, operation.id]);
                                } else {
                                  setSelectedItems(selectedItems.filter(id => id !== operation.id));
                                }
                              }}
                              className="rounded"
                            />
                          </td>
                          <td className="px-6 py-4 font-semibold text-gray-800">{operation.client_username}</td>
                          <td className="px-6 py-4">
                            <span className={`px-3 py-1 rounded-full text-sm font-semibold ${
                              operation.type === 'balance_add' ? 'bg-green-100 text-green-800' :
                              operation.type === 'card_request' ? 'bg-blue-100 text-blue-800' :
                              'bg-purple-100 text-purple-800'
                            }`}>
                              {operation.type === 'balance_add' ? 'إضافة رصيد' :
                               operation.type === 'card_request' ? 'طلب كرت' : 'إضافة كروت'}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`font-bold text-lg ${
                              operation.amount > 0 ? 'text-green-600' : 'text-red-600'
                            }`}>
                              {operation.amount > 0 ? '+' : ''}{operation.amount.toLocaleString()} ريال
                            </span>
                          </td>
                          <td className="px-6 py-4 text-gray-600 font-medium">{new Date(operation.created_at).toLocaleDateString('ar-SA')}</td>
                          <td className="px-6 py-4">
                            <button
                              onClick={() => handleDeleteOperation(operation.id)}
                              disabled={loading}
                              className="text-red-600 hover:text-red-700 disabled:text-gray-400 p-2 rounded-lg hover:bg-red-50 transition-colors"
                              title="حذف العملية"
                            >
                              <i className="ri-delete-bin-line text-lg"></i>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
