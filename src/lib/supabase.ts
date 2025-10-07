import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_PUBLIC_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_PUBLIC_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// أنواع البيانات
export interface Client {
  id: string
  username: string
  password: string
  balance: number
  cards: string[]
  created_at: string
}

export interface Operation {
  id: string
  client_id: string
  client_username: string
  type: 'balance_add' | 'card_request' | 'card_add'
  amount: number
  card_number?: string
  created_at: string
}

export interface Notification {
  id: string
  client_id: string
  message: string
  type: 'success' | 'error'
  read: boolean
  created_at: string
}

// دوال إدارة العملاء
export const clientService = {
  // جلب جميع العملاء
  async getAll() {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .order('created_at', { ascending: false })
    
    if (error) throw error
    return data
  },

  // إضافة عميل جديد
  async create(client: Omit<Client, 'id' | 'created_at'>) {
    const { data, error } = await supabase
      .from('clients')
      .insert([client])
      .select()
      .single()
    
    if (error) throw error
    return data
  },

  // تحديث رصيد العميل
  async updateBalance(id: string, newBalance: number) {
    const { data, error } = await supabase
      .from('clients')
      .update({ balance: newBalance })
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    return data
  },

  // تحديث كروت العميل
  async updateCards(id: string, cards: string[]) {
    const { data, error } = await supabase
      .from('clients')
      .update({ cards })
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    return data
  },

  // البحث عن عميل بالاسم وكلمة المرور
  async findByCredentials(username: string, password: string) {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('username', username)
      .eq('password', password)
      .single()
    
    if (error && error.code !== 'PGRST116') throw error
    return data
  },

  // البحث عن عميل بالاسم
  async findByUsername(username: string) {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('username', username)
      .single()
    
    if (error && error.code !== 'PGRST116') throw error
    return data
  }
}

// دوال إدارة العمليات
export const operationService = {
  // جلب جميع العمليات
  async getAll() {
    const { data, error } = await supabase
      .from('operations')
      .select('*')
      .order('created_at', { ascending: false })
    
    if (error) throw error
    return data
  },

  // إضافة عملية جديدة
  async create(operation: Omit<Operation, 'id' | 'created_at'>) {
    const { data, error } = await supabase
      .from('operations')
      .insert([operation])
      .select()
      .single()
    
    if (error) throw error
    return data
  },

  // جلب عمليات عميل محدد
  async getByClientId(clientId: string) {
    const { data, error } = await supabase
      .from('operations')
      .select('*')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
    
    if (error) throw error
    return data
  },

  // حذف عملية
  async delete(id: string) {
    const { error } = await supabase
      .from('operations')
      .delete()
      .eq('id', id)
    
    if (error) throw error
  }
}

// دوال إدارة الإشعارات
export const notificationService = {
  // إضافة إشعار جديد
  async create(notification: Omit<Notification, 'id' | 'created_at'>) {
    const { data, error } = await supabase
      .from('notifications')
      .insert([notification])
      .select()
      .single()
    
    if (error) throw error
    return data
  },

  // جلب إشعارات عميل محدد
  async getByClientId(clientId: string) {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
    
    if (error) throw error
    return data
  },

  // تحديد الإشعارات كمقروءة
  async markAsRead(clientId: string) {
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('client_id', clientId)
      .eq('read', false)
    
    if (error) throw error
  }
}