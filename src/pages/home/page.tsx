
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Home() {
  const navigate = useNavigate();

  useEffect(() => {
    // إعادة توجيه إلى صفحة تسجيل الدخول
    navigate('/login');
  }, [navigate]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-800 mb-4" style={{ fontFamily: '"Pacifico", serif' }}>
          شبكة سلطان نت
        </h1>
        <p className="text-gray-600">جاري التحويل إلى صفحة تسجيل الدخول...</p>
      </div>
    </div>
  );
}
