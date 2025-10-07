import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { clientService, operationService, notificationService } from '@/lib/supabase';

interface Notification {
  id: string;
  message: string;
  type: 'success' | 'error';
}

interface Operation {
  id: string;
  type: 'card_request' | 'balance_add';
  amount: number;
  card_number?: string;
  created_at: string;
}

interface Client {
  id: string;
  username: string;
  password: string;
  balance: number;
  cards: string[];
  created_at: string;
}

export default function ClientDashboard() {
  const [balance, setBalance] = useState(0);
  const [availableCards, setAvailableCards] = useState(0);
  const [isRequesting, setIsRequesting] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [generatedCard, setGeneratedCard] = useState<string>('');
  const [showCardModal, setShowCardModal] = useState(false);
  const [currentClient, setCurrentClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const username = localStorage.getItem('username') || 'عميل';

  useEffect(() => {
    loadClientData();
  }, []);

  const loadClientData = async () => {
    setLoading(true);
    try {
      // جلب بيانات العميل الحالي
      const client = await clientService.findByUsername(username);
      if (client) {
        setCurrentClient(client);
        setBalance(client.balance);
        setAvailableCards(client.cards.length);
        
        // جلب عمليات العميل
        const clientOperations = await operationService.getByClientId(client.id);
        setOperations(clientOperations || []);
        
        // جلب الإشعارات غير المقروءة
        await checkForNotifications(client.id);
      } else {
        showNotification('العميل غير موجود', 'error');
        navigate('/login');
      }
    } catch (error) {
      console.error('خطأ في تحميل بيانات العميل:', error);
      showNotification('خطأ في تحميل البيانات', 'error');
    } finally {
      setLoading(false);
    }
  };

  const checkForNotifications = async (clientId: string) => {
    try {
      const clientNotifications = await notificationService.getByClientId(clientId);
      const unreadNotifications = clientNotifications?.filter(notif => !notif.read) || [];
      
      unreadNotifications.forEach(notif => {
        showNotification(notif.message, notif.type);
      });
      
      // تحديد الإشعارات كمقروءة
      if (unreadNotifications.length > 0) {
        await notificationService.markAsRead(clientId);
      }
    } catch (error) {
      console.error('خطأ في جلب الإشعارات:', error);
    }
  };

  const showNotification = (message: string, type: 'success' | 'error') => {
    const id = Date.now().toString();
    const notification = { id, message, type };
    setNotifications(prev => [...prev, notification]);
    
    // إزالة الإشعار بعد 5 ثوانٍ
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  };

  const clearAllNotifications = () => {
    setNotifications([]);
  };

  const handleRequestCard = async () => {
    if (!currentClient) {
      showNotification('خطأ في بيانات العميل', 'error');
      return;
    }

    if (balance < 500) {
      showNotification('الرصيد غير كافي لطلب كرت', 'error');
      return;
    }

    if (availableCards <= 0) {
      showNotification('لا توجد كروت متوفرة', 'error');
      return;
    }

    setIsRequesting(true);

    try {
      // محاكاة طلب الكرت لمدة 2 ثانية
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // اختيار كرت عشوائي من الكروت المتوفرة
      const randomIndex = Math.floor(Math.random() * currentClient.cards.length);
      const selectedCard = currentClient.cards[randomIndex];
      
      // إزالة الكرت من قائمة الكروت المتوفرة
      const updatedCards = currentClient.cards.filter((_, index) => index !== randomIndex);
      const newBalance = currentClient.balance - 500;
      
      // تحديث بيانات العميل في قاعدة البيانات
      await Promise.all([
        clientService.updateBalance(currentClient.id, newBalance),
        clientService.updateCards(currentClient.id, updatedCards)
      ]);
      
      // تحديث الحالة المحلية
      setBalance(newBalance);
      setAvailableCards(updatedCards.length);
      setGeneratedCard(selectedCard);
      setShowCardModal(true);
      
      // إضافة العملية إلى السجل
      await operationService.create({
        client_id: currentClient.id,
        client_username: currentClient.username,
        type: 'card_request',
        amount: -500,
        card_number: selectedCard
      });
      
      // تحديث قائمة العمليات
      const updatedOperations = await operationService.getByClientId(currentClient.id);
      setOperations(updatedOperations || []);
      
      // تحديث بيانات العميل المحلية
      setCurrentClient(prev => prev ? {
        ...prev,
        balance: newBalance,
        cards: updatedCards
      } : null);
      
      // إظهار الإشعارات
      showNotification(`تم توليد الكرت بنجاح`, 'success');
      showNotification(`تم خصم 500 ريال من رصيدك`, 'error');
      
      // مسح جميع الإشعارات بعد 5 ثوانٍ
      setTimeout(() => {
        clearAllNotifications();
      }, 5000);
      
    } catch (error) {
      console.error('خطأ في طلب الكرت:', error);
      showNotification('حدث خطأ أثناء طلب الكرت', 'error');
    } finally {
      setIsRequesting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      showNotification('تم نسخ الكرت بنجاح', 'success');
      
      // مسح جميع الإشعارات بعد 5 ثوانٍ
      setTimeout(() => {
        clearAllNotifications();
      }, 5000);
    }).catch(() => {
      showNotification('فشل في نسخ الكرت', 'error');
    });
  };

  const handleLogout = () => {
    localStorage.removeItem('userType');
    localStorage.removeItem('username');
    navigate('/');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-black to-gray-800 flex items-center justify-center">
        <div className="text-center">
          <i className="ri-loader-4-line animate-spin text-4xl text-yellow-400 mb-4"></i>
          <p className="text-yellow-300">جاري تحميل البيانات...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-black to-gray-800">
      {/* شريط التنقل العلوي */}
      <div className="bg-black/90 backdrop-blur-sm shadow-lg border-b border-yellow-500/30">
        <div className="max-w-md mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-xl font-bold text-yellow-400" style={{ fontFamily: '"Pacifico", serif' }}>
            شبكة سلطان نت
          </h1>
          <button
            onClick={handleLogout}
            className="text-yellow-400 hover:text-yellow-300 font-medium transition-colors"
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
            className={`p-4 rounded-xl shadow-lg backdrop-blur-sm border ${
              notification.type === 'success' 
                ? 'bg-yellow-500/90 text-black border-yellow-400' 
                : 'bg-red-500/90 text-white border-red-400'
            }`}
          >
            {notification.message}
          </div>
        ))}
      </div>

      {/* نافذة عرض الكرت */}
      {showCardModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900/95 backdrop-blur-sm rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-yellow-500/30">
            <div className="text-center">
              <div className="w-16 h-16 bg-yellow-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <i className="ri-bank-card-line text-3xl text-yellow-400"></i>
              </div>
              <h3 className="text-xl font-semibold text-yellow-400 mb-2">تم توليد الكرت بنجاح</h3>
              <div className="bg-black/40 rounded-lg p-4 mb-4 border border-yellow-500/20">
                <p className="text-sm text-yellow-300 mb-2">رقم الكرت:</p>
                <div className="flex items-center justify-between bg-gray-800/90 rounded-lg p-3 border border-yellow-500/30">
                  <span className="font-mono text-lg font-semibold text-yellow-400">{generatedCard}</span>
                  <button
                    onClick={() => copyToClipboard(generatedCard)}
                    className="text-yellow-400 hover:text-yellow-300 p-1 transition-colors"
                    title="نسخ الكرت"
                  >
                    <i className="ri-file-copy-line text-xl"></i>
                  </button>
                </div>
              </div>
              <button
                onClick={() => setShowCardModal(false)}
                className="w-full bg-yellow-500 hover:bg-yellow-400 text-black font-medium py-3 px-4 rounded-lg transition duration-200"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* المحتوى الرئيسي */}
      <div className="max-w-md mx-auto p-4 space-y-6">
        {/* ترحيب */}
        <div className="bg-black/80 backdrop-blur-sm rounded-2xl shadow-lg p-6 text-center border border-yellow-500/30">
          <h2 className="text-2xl font-bold text-yellow-400 mb-2">
            مرحباً {username}
          </h2>
          <p className="text-yellow-300">إدارة حسابك وطلب الكروت</p>
        </div>

        {/* معلومات الحساب */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-black/80 backdrop-blur-sm rounded-2xl shadow-lg p-6 text-center border border-yellow-500/30">
            <div className="w-12 h-12 bg-yellow-500/20 rounded-full flex items-center justify-center mx-auto mb-3">
              <i className="ri-wallet-3-line text-2xl text-yellow-400"></i>
            </div>
            <h3 className="text-lg font-bold text-yellow-400 mb-2">رصيدك</h3>
            <p className="text-2xl font-bold text-yellow-300 mb-1">{balance.toLocaleString()}</p>
            <p className="text-sm font-semibold text-yellow-500">ريال يمني</p>
          </div>

          <div className="bg-black/80 backdrop-blur-sm rounded-2xl shadow-lg p-6 text-center border border-yellow-500/30">
            <div className="w-12 h-12 bg-yellow-500/20 rounded-full flex items-center justify-center mx-auto mb-3">
              <i className="ri-bank-card-line text-2xl text-yellow-400"></i>
            </div>
            <h3 className="text-lg font-bold text-yellow-400 mb-2">جاهز للطلب</h3>
            <p className="text-2xl font-bold text-yellow-300 mb-1">{availableCards}</p>
            <p className="text-sm font-semibold text-yellow-500">كرت متاح</p>
          </div>
        </div>

        {/* طلب كرت */}
        <div className="bg-black/80 backdrop-blur-sm rounded-2xl shadow-lg p-6 border border-yellow-500/30">
          <h3 className="text-lg font-semibold text-yellow-400 mb-4 text-center">
            طلب كرت جديد
          </h3>
          
          <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4 mb-4">
            <p className="text-sm text-yellow-300 text-center">
              <i className="ri-information-line ml-1"></i>
              الكروت المتوفرة: أبو ٥٠٠ ريال يمني
            </p>
          </div>

          <button
            onClick={handleRequestCard}
            disabled={isRequesting || balance < 500 || availableCards <= 0}
            className="w-full bg-yellow-500 hover:bg-yellow-400 disabled:bg-gray-600 text-black font-medium py-4 px-6 rounded-lg transition duration-200 flex items-center justify-center shadow-lg disabled:text-gray-400"
          >
            {isRequesting ? (
              <>
                <i className="ri-loader-4-line animate-spin ml-2"></i>
                جاري توليد الكرت...
              </>
            ) : (
              <>
                <i className="ri-add-circle-line ml-2"></i>
                طلب كرت (٥٠٠ ريال)
              </>
            )}
          </button>

          {(balance < 500 || availableCards <= 0) && (
            <p className="text-sm text-red-400 text-center mt-2">
              {balance < 500 ? 'الرصيد غير كافي' : 'لا توجد كروت متوفرة'}
            </p>
          )}
        </div>

        {/* سجل العمليات */}
        <div className="bg-black/80 backdrop-blur-sm rounded-2xl shadow-lg p-6 border border-yellow-500/30">
          <h3 className="text-lg font-semibold text-yellow-400 mb-4 text-center">
            آخر العمليات
          </h3>
          
          <div className="space-y-3">
            {operations.slice(0, 5).map((operation) => (
              <div key={operation.id} className="flex justify-between items-center p-3 bg-gray-800/60 rounded-lg border border-yellow-500/20">
                <div>
                  <p className="font-medium text-yellow-300">
                    {operation.type === 'card_request' ? 'طلب كرت' : 'إضافة رصيد'}
                  </p>
                  <p className="text-sm text-gray-400">{new Date(operation.created_at).toLocaleDateString('ar-SA')}</p>
                </div>
                <div className="text-right">
                  <p className={`font-bold ${operation.amount > 0 ? 'text-yellow-400' : 'text-red-400'}`}>
                    {operation.amount > 0 ? '+' : ''}{operation.amount.toLocaleString()} ريال
                  </p>
                  {operation.card_number && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400 font-mono">{operation.card_number}</span>
                      <button
                        onClick={() => copyToClipboard(operation.card_number!)}
                        className="text-yellow-400 hover:text-yellow-300 transition-colors"
                        title="نسخ الكرت"
                      >
                        <i className="ri-file-copy-line text-sm"></i>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            
            {operations.length === 0 && (
              <p className="text-center text-gray-500 py-4">لا توجد عمليات سابقة</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}