export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_report_runs: {
        Row: {
          completed_at: string | null
          created_at: string
          error: string | null
          id: string
          lease_expires_at: string
          report_id: string
          result: string
          scheduled_for: string
          status: string
          user_id: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          lease_expires_at?: string
          report_id: string
          result?: string
          scheduled_for?: string
          status?: string
          user_id: string
          viewed_at?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          lease_expires_at?: string
          report_id?: string
          result?: string
          scheduled_for?: string
          status?: string
          user_id?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_report_runs_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "ai_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_reports: {
        Row: {
          active: boolean
          created_at: string
          frequency: string
          id: string
          instruction: string
          interval_hours: number
          interval_unit: string
          interval_value: number
          month_day: number
          next_run_at: string | null
          pause_reason: string | null
          sheets: string[]
          time_of_day: string
          timezone: string
          title: string
          updated_at: string
          user_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          frequency?: string
          id?: string
          instruction: string
          interval_hours?: number
          interval_unit?: string
          interval_value?: number
          month_day?: number
          next_run_at?: string | null
          pause_reason?: string | null
          sheets: string[]
          time_of_day?: string
          timezone?: string
          title: string
          updated_at?: string
          user_id: string
          weekday?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          frequency?: string
          id?: string
          instruction?: string
          interval_hours?: number
          interval_unit?: string
          interval_value?: number
          month_day?: number
          next_run_at?: string | null
          pause_reason?: string | null
          sheets?: string[]
          time_of_day?: string
          timezone?: string
          title?: string
          updated_at?: string
          user_id?: string
          weekday?: number
        }
        Relationships: []
      }
      auto_months: {
        Row: {
          created_at: string
          period: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          period: string
          title: string
        }
        Update: {
          created_at?: string
          period?: string
          title?: string
        }
        Relationships: []
      }
      chat_actions: {
        Row: {
          before_values: Json | null
          created_at: string
          id: string
          kind: string
          row_index: number | null
          sheet_title: string
          status: string
          thread_id: string
          user_id: string
          values: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          before_values?: Json | null
          created_at?: string
          id?: string
          kind: string
          row_index?: number | null
          sheet_title: string
          status?: string
          thread_id: string
          user_id: string
          values: NonNullable<Json>
        }
        Update: {
          before_values?: Json | null
          created_at?: string
          id?: string
          kind?: string
          row_index?: number | null
          sheet_title?: string
          status?: string
          thread_id?: string
          user_id?: string
          values?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "chat_actions_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          created_at: string
          id: string
          thread_id: string
          ui_message: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          thread_id: string
          ui_message: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          thread_id?: string
          ui_message?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          active_run_id: string | null
          created_at: string
          id: string
          sheet_title: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_run_id?: string | null
          created_at?: string
          id?: string
          sheet_title?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_run_id?: string | null
          created_at?: string
          id?: string
          sheet_title?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chatgpt_connections: {
        Row: {
          access_expires_at: string | null
          access_token_ciphertext: string | null
          client_id: string | null
          created_at: string
          email: string | null
          host_id: string
          id_token_ciphertext: string | null
          model: string | null
          refresh_token_ciphertext: string | null
          scopes: string[]
          subject: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_expires_at?: string | null
          access_token_ciphertext?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          host_id: string
          id_token_ciphertext?: string | null
          model?: string | null
          refresh_token_ciphertext?: string | null
          scopes?: string[]
          subject?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_expires_at?: string | null
          access_token_ciphertext?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          host_id?: string
          id_token_ciphertext?: string | null
          model?: string | null
          refresh_token_ciphertext?: string | null
          scopes?: string[]
          subject?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chatgpt_oauth_attempts: {
        Row: {
          client_id: string
          created_at: string
          expires_at: string
          nonce: string
          redirect_uri: string
          state: string
          user_id: string
          verifier_ciphertext: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          expires_at: string
          nonce: string
          redirect_uri: string
          state: string
          user_id: string
          verifier_ciphertext: string
        }
        Update: {
          client_id?: string
          created_at?: string
          expires_at?: string
          nonce?: string
          redirect_uri?: string
          state?: string
          user_id?: string
          verifier_ciphertext?: string
        }
        Relationships: []
      }
      dashboard_access: {
        Row: {
          expires_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          user_id: string
        }
        Update: {
          expires_at?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          attempts: number
          body: string | null
          created_at: string
          delivered_at: string | null
          error: string | null
          expires_at: string | null
          failed_at: string | null
          fallback_at: string | null
          id: string
          kind: string
          locked_at: string | null
          meta_attempted_at: string | null
          meta_error: string | null
          meta_message_id: string | null
          meta_status: string | null
          next_attempt_at: string | null
          provider: string
          provider_message_id: string | null
          provider_queue_id: string | null
          read_at: string | null
          report: string | null
          schedule_id: string
          scheduled_for: string | null
          sent_at: string | null
          sent_via: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body?: string | null
          created_at?: string
          delivered_at?: string | null
          error?: string | null
          expires_at?: string | null
          failed_at?: string | null
          fallback_at?: string | null
          id?: string
          kind?: string
          locked_at?: string | null
          meta_attempted_at?: string | null
          meta_error?: string | null
          meta_message_id?: string | null
          meta_status?: string | null
          next_attempt_at?: string | null
          provider?: string
          provider_message_id?: string | null
          provider_queue_id?: string | null
          read_at?: string | null
          report?: string | null
          schedule_id: string
          scheduled_for?: string | null
          sent_at?: string | null
          sent_via?: string
          status?: string
        }
        Update: {
          attempts?: number
          body?: string | null
          created_at?: string
          delivered_at?: string | null
          error?: string | null
          expires_at?: string | null
          failed_at?: string | null
          fallback_at?: string | null
          id?: string
          kind?: string
          locked_at?: string | null
          meta_attempted_at?: string | null
          meta_error?: string | null
          meta_message_id?: string | null
          meta_status?: string | null
          next_attempt_at?: string | null
          provider?: string
          provider_message_id?: string | null
          provider_queue_id?: string | null
          read_at?: string | null
          report?: string | null
          schedule_id?: string
          scheduled_for?: string | null
          sent_at?: string | null
          sent_via?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_schedules: {
        Row: {
          active: boolean
          created_at: string
          ddd: string
          id: string
          interval_unit: string
          interval_value: number
          last_error: string | null
          last_report: string | null
          last_sent_at: string | null
          last_status: string | null
          message: string
          mode: string
          name: string
          next_run_at: string
          number: string
          phone: string
          selected_sheets: string[]
          start_at: string
          template_name: string | null
          template_status: string | null
          updated_at: string
          user_id: string
          weekdays: number[]
          window_end: string | null
          window_start: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          ddd: string
          id?: string
          interval_unit: string
          interval_value: number
          last_error?: string | null
          last_report?: string | null
          last_sent_at?: string | null
          last_status?: string | null
          message: string
          mode?: string
          name: string
          next_run_at: string
          number: string
          phone: string
          selected_sheets?: string[]
          start_at: string
          template_name?: string | null
          template_status?: string | null
          updated_at?: string
          user_id: string
          weekdays?: number[]
          window_end?: string | null
          window_start?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          ddd?: string
          id?: string
          interval_unit?: string
          interval_value?: number
          last_error?: string | null
          last_report?: string | null
          last_sent_at?: string | null
          last_status?: string | null
          message?: string
          mode?: string
          name?: string
          next_run_at?: string
          number?: string
          phone?: string
          selected_sheets?: string[]
          start_at?: string
          template_name?: string | null
          template_status?: string | null
          updated_at?: string
          user_id?: string
          weekdays?: number[]
          window_end?: string | null
          window_start?: string | null
        }
        Relationships: []
      }
      whatsapp_webhook_events: {
        Row: {
          attempts: number
          delivery_id: string
          event: string
          id: string
          last_attempt_at: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          processing_error: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          delivery_id: string
          event: string
          id?: string
          last_attempt_at?: string | null
          payload: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Update: {
          attempts?: number
          delivery_id?: string
          event?: string
          id?: string
          last_attempt_at?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
