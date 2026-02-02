import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://uvflltragxfslirwygyt.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV2ZmxsdHJhZ3hmc2xpcnd5Z3l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjkxODk0MjgsImV4cCI6MjA4NDc2NTQyOH0.2T5smmnYNVxaaGbORnolnxOcdg_TFQoRwsezqfU9WmA';

const customSupabaseClient = createClient(supabaseUrl, supabaseAnonKey);

export default customSupabaseClient;

export { 
    customSupabaseClient,
    customSupabaseClient as supabase,
};
