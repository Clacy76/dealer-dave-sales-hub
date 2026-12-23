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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      alert_prefs: {
        Row: {
          dealership_id: string
          muted_kinds: string[]
          quiet_end: string | null
          quiet_start: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          muted_kinds?: string[]
          quiet_end?: string | null
          quiet_start?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          dealership_id?: string
          muted_kinds?: string[]
          quiet_end?: string | null
          quiet_start?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_prefs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      alert_settings: {
        Row: {
          dealership_id: string
          escalate_minutes: number
          pool_user_ids: string[]
          qr_throttle_minutes: number
          routing: string
          rr_cursor: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          escalate_minutes?: number
          pool_user_ids?: string[]
          qr_throttle_minutes?: number
          routing?: string
          rr_cursor?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dealership_id?: string
          escalate_minutes?: number
          pool_user_ids?: string[]
          qr_throttle_minutes?: number
          routing?: string
          rr_cursor?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alert_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          arrival_confirmed_at: string | null
          arrival_confirmed_by: string | null
          assigned_to: string
          created_at: string
          created_by: string
          customer_id: string
          dealership_id: string
          ends_at: string
          id: string
          kind: string
          notes: string | null
          source: string
          starts_at: string
          status: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          arrival_confirmed_at?: string | null
          arrival_confirmed_by?: string | null
          assigned_to: string
          created_at?: string
          created_by?: string
          customer_id: string
          dealership_id: string
          ends_at: string
          id?: string
          kind?: string
          notes?: string | null
          source?: string
          starts_at: string
          status?: string
          vehicle_id?: string | null
        }
        Update: {
          arrival_confirmed_at?: string | null
          arrival_confirmed_by?: string | null
          assigned_to?: string
          created_at?: string
          created_by?: string
          customer_id?: string
          dealership_id?: string
          ends_at?: string
          id?: string
          kind?: string
          notes?: string | null
          source?: string
          starts_at?: string
          status?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          proposals: NonNullable<Json>
          role: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          proposals?: NonNullable<Json>
          role: string
          thread_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          proposals?: NonNullable<Json>
          role?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "assistant_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_threads: {
        Row: {
          agent: string
          context_id: string | null
          context_type: string
          created_at: string
          dealership_id: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent: string
          context_id?: string | null
          context_type?: string
          created_at?: string
          dealership_id: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          agent?: string
          context_id?: string | null
          context_type?: string
          created_at?: string
          dealership_id?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_threads_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          dealership_id: string | null
          details: NonNullable<Json>
          entity: string | null
          entity_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          dealership_id?: string | null
          details?: NonNullable<Json>
          entity?: string | null
          entity_id?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          dealership_id?: string | null
          details?: NonNullable<Json>
          entity?: string | null
          entity_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      business_card_shoppers: {
        Row: {
          card_id: string
          consent_at: string
          created_at: string
          customer_id: string | null
          dealership_id: string
          id: string
          name: string
          phone: string
          shopper_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          consent_at?: string
          created_at?: string
          customer_id?: string | null
          dealership_id: string
          id?: string
          name: string
          phone: string
          shopper_user_id: string
          updated_at?: string
        }
        Update: {
          card_id?: string
          consent_at?: string
          created_at?: string
          customer_id?: string | null
          dealership_id?: string
          id?: string
          name?: string
          phone?: string
          shopper_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_card_shoppers_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "business_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_card_shoppers_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_card_shoppers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      business_cards: {
        Row: {
          active: boolean
          bio: string | null
          created_at: string
          dealership_id: string
          display_name: string
          email: string | null
          id: string
          phone: string | null
          title: string | null
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          bio?: string | null
          created_at?: string
          dealership_id: string
          display_name: string
          email?: string | null
          id?: string
          phone?: string | null
          title?: string | null
          token?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          active?: boolean
          bio?: string | null
          created_at?: string
          dealership_id?: string
          display_name?: string
          email?: string | null
          id?: string
          phone?: string | null
          title?: string | null
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_cards_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      card_events: {
        Row: {
          card_id: string
          created_at: string
          customer_id: string | null
          dealership_id: string
          id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          customer_id?: string | null
          dealership_id: string
          id?: string
          kind: string
        }
        Update: {
          card_id?: string
          created_at?: string
          customer_id?: string | null
          dealership_id?: string
          id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_events_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "business_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_events_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          author_id: string | null
          body: string
          conversation_id: string
          created_at: string
          dealership_id: string
          id: string
          kind: string
          qr_request_id: string | null
          qr_role: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          conversation_id: string
          created_at?: string
          dealership_id: string
          id?: string
          kind: string
          qr_request_id?: string | null
          qr_role?: string | null
        }
        Update: {
          author_id?: string | null
          body?: string
          conversation_id?: string
          created_at?: string
          dealership_id?: string
          id?: string
          kind?: string
          qr_request_id?: string | null
          qr_role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_reads: {
        Row: {
          conversation_id: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_reads_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          assigned_to: string | null
          channel: string
          created_at: string
          created_by: string
          customer_id: string
          dealership_id: string
          handler: string
          handoff_ack_at: string | null
          handoff_claimed_at: string | null
          handoff_claimed_by: string | null
          handoff_reason: string | null
          handoff_requested_at: string | null
          handoff_sla_due_at: string | null
          handoff_status: string
          id: string
          last_message_at: string
          staff_started: boolean
          status: string
          taken_over_at: string | null
          taken_over_by: string | null
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          channel?: string
          created_at?: string
          created_by?: string
          customer_id: string
          dealership_id: string
          handler?: string
          handoff_ack_at?: string | null
          handoff_claimed_at?: string | null
          handoff_claimed_by?: string | null
          handoff_reason?: string | null
          handoff_requested_at?: string | null
          handoff_sla_due_at?: string | null
          handoff_status?: string
          id?: string
          last_message_at?: string
          staff_started?: boolean
          status?: string
          taken_over_at?: string | null
          taken_over_by?: string | null
          vehicle_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          channel?: string
          created_at?: string
          created_by?: string
          customer_id?: string
          dealership_id?: string
          handler?: string
          handoff_ack_at?: string | null
          handoff_claimed_at?: string | null
          handoff_claimed_by?: string | null
          handoff_reason?: string | null
          handoff_requested_at?: string | null
          handoff_sla_due_at?: string | null
          handoff_status?: string
          id?: string
          last_message_at?: string
          staff_started?: boolean
          status?: string
          taken_over_at?: string | null
          taken_over_by?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          assigned_to: string | null
          card_id: string | null
          city: string | null
          contact_consent_at: string | null
          country: string
          created_at: string
          created_by: string
          dealership_id: string
          delete_reason: string | null
          deleted_at: string | null
          deleted_by: string | null
          email: string | null
          first_name: string
          id: string
          inquiry_source: string | null
          last_name: string | null
          phone: string | null
          postal_code: string | null
          preferred_language: string | null
          qr_campaign: string | null
          qr_placement: string | null
          qr_sign_id: string | null
          region: string | null
          sale_confirmed_at: string | null
          sale_confirmed_by: string | null
          source: string
          status: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          card_id?: string | null
          city?: string | null
          contact_consent_at?: string | null
          country?: string
          created_at?: string
          created_by?: string
          dealership_id: string
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          email?: string | null
          first_name: string
          id?: string
          inquiry_source?: string | null
          last_name?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_language?: string | null
          qr_campaign?: string | null
          qr_placement?: string | null
          qr_sign_id?: string | null
          region?: string | null
          sale_confirmed_at?: string | null
          sale_confirmed_by?: string | null
          source?: string
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          card_id?: string | null
          city?: string | null
          contact_consent_at?: string | null
          country?: string
          created_at?: string
          created_by?: string
          dealership_id?: string
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          email?: string | null
          first_name?: string
          id?: string
          inquiry_source?: string | null
          last_name?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_language?: string | null
          qr_campaign?: string | null
          qr_placement?: string | null
          qr_sign_id?: string | null
          region?: string | null
          sale_confirmed_at?: string | null
          sale_confirmed_by?: string | null
          source?: string
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_qr_sign_id_fkey"
            columns: ["qr_sign_id"]
            isOneToOne: false
            referencedRelation: "signage_signs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_game_plans: {
        Row: {
          created_by: string
          day: string
          dealership_id: string
          id: string
          priorities: string
          published_at: string | null
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_by: string
          day: string
          dealership_id: string
          id?: string
          priorities: string
          published_at?: string | null
          timezone: string
        }
        Update: {
          created_by?: string
          day?: string
          dealership_id?: string
          id?: string
          priorities?: string
          published_at?: string | null
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_game_plans_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_game_recipients: {
        Row: {
          acknowledged_at: string | null
          plan_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          plan_id: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string | null
          plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_game_recipients_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "daily_game_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_game_targets: {
        Row: {
          id: string
          kind: string
          label: string
          plan_id: string
          quantity: number
          reported: number
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          label: string
          plan_id: string
          quantity: number
          reported?: number
          task_id?: string | null
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          label?: string
          plan_id?: string
          quantity?: number
          reported?: number
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_game_targets_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "daily_game_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_game_targets_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "sales_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      dave_agent_versions: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          note: string | null
          published_at: string | null
          published_by: string | null
          state: string
          version: number
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          created_by: string
          dealership_id: string
          id?: string
          note?: string | null
          published_at?: string | null
          published_by?: string | null
          state?: string
          version: number
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          note?: string | null
          published_at?: string | null
          published_by?: string | null
          state?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dave_agent_versions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dave_budgets: {
        Row: {
          dealership_id: string
          monthly_cap_credits: number | null
          updated_at: string
          updated_by: string | null
          warn_pct: number
          warned_month: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          monthly_cap_credits?: number | null
          updated_at?: string
          updated_by?: string | null
          warn_pct?: number
          warned_month?: string | null
        }
        Update: {
          dealership_id?: string
          monthly_cap_credits?: number | null
          updated_at?: string
          updated_by?: string | null
          warn_pct?: number
          warned_month?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dave_budgets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dave_qr_chats: {
        Row: {
          account_user_id: string | null
          conversation_id: string | null
          created_at: string
          customer_id: string | null
          dealership_id: string
          entry: string | null
          expires_at: string
          facts: NonNullable<Json>
          id: string
          last_request: string | null
          last_response: Json | null
          last_turn_at: string | null
          revoked_at: string | null
          secret_hash: string
          selected_vehicle_id: string | null
          sign_id: string
          test: boolean
          transcript: NonNullable<Json>
          turns: number
        }
        ComputedFields: never
        Insert: {
          account_user_id?: string | null
          conversation_id?: string | null
          created_at?: string
          customer_id?: string | null
          dealership_id: string
          entry?: string | null
          expires_at?: string
          facts?: NonNullable<Json>
          id?: string
          last_request?: string | null
          last_response?: Json | null
          last_turn_at?: string | null
          revoked_at?: string | null
          secret_hash: string
          selected_vehicle_id?: string | null
          sign_id: string
          test?: boolean
          transcript?: NonNullable<Json>
          turns?: number
        }
        Update: {
          account_user_id?: string | null
          conversation_id?: string | null
          created_at?: string
          customer_id?: string | null
          dealership_id?: string
          entry?: string | null
          expires_at?: string
          facts?: NonNullable<Json>
          id?: string
          last_request?: string | null
          last_response?: Json | null
          last_turn_at?: string | null
          revoked_at?: string | null
          secret_hash?: string
          selected_vehicle_id?: string | null
          sign_id?: string
          test?: boolean
          transcript?: NonNullable<Json>
          turns?: number
        }
        Relationships: [
          {
            foreignKeyName: "dave_qr_chats_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_qr_chats_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_qr_chats_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_qr_chats_selected_vehicle_id_fkey"
            columns: ["selected_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_qr_chats_sign_id_fkey"
            columns: ["sign_id"]
            isOneToOne: false
            referencedRelation: "signage_signs"
            referencedColumns: ["id"]
          },
        ]
      }
      dave_qr_settings: {
        Row: {
          dealership_id: string
          enabled: boolean
          inventory_max_age_hours: number
          service_script: string
          service_trade_enabled: boolean
          showroom_script: string
          test_only: boolean
          trade_script: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          enabled?: boolean
          inventory_max_age_hours?: number
          service_script?: string
          service_trade_enabled?: boolean
          showroom_script?: string
          test_only?: boolean
          trade_script?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dealership_id?: string
          enabled?: boolean
          inventory_max_age_hours?: number
          service_script?: string
          service_trade_enabled?: boolean
          showroom_script?: string
          test_only?: boolean
          trade_script?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dave_qr_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dave_session_messages: {
        Row: {
          ai_translated: boolean
          body: string
          created_at: string
          dealership_id: string
          id: string
          language: string | null
          role: string
          session_id: string
          stage: string | null
        }
        ComputedFields: never
        Insert: {
          ai_translated?: boolean
          body: string
          created_at?: string
          dealership_id: string
          id?: string
          language?: string | null
          role: string
          session_id: string
          stage?: string | null
        }
        Update: {
          ai_translated?: boolean
          body?: string
          created_at?: string
          dealership_id?: string
          id?: string
          language?: string | null
          role?: string
          session_id?: string
          stage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dave_session_messages_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_session_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "dave_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      dave_sessions: {
        Row: {
          agent_version_id: string | null
          conversation_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          dealership_id: string
          declined: string[]
          facts: NonNullable<Json>
          handed_off_at: string | null
          id: string
          language: string
          language_source: string
          mode: string
          next_action: string | null
          stage: string
          stage_completed: NonNullable<Json>
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_version_id?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          dealership_id: string
          declined?: string[]
          facts?: NonNullable<Json>
          handed_off_at?: string | null
          id?: string
          language?: string
          language_source?: string
          mode?: string
          next_action?: string | null
          stage?: string
          stage_completed?: NonNullable<Json>
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          agent_version_id?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          dealership_id?: string
          declined?: string[]
          facts?: NonNullable<Json>
          handed_off_at?: string | null
          id?: string
          language?: string
          language_source?: string
          mode?: string
          next_action?: string | null
          stage?: string
          stage_completed?: NonNullable<Json>
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dave_sessions_agent_version_id_fkey"
            columns: ["agent_version_id"]
            isOneToOne: false
            referencedRelation: "dave_agent_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_sessions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_sessions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_sessions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dave_sessions_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      dave_usage_monthly: {
        Row: {
          calls: number
          dealership_id: string
          est_credits: number
          kind: string
          month: string
        }
        ComputedFields: never
        Insert: {
          calls?: number
          dealership_id: string
          est_credits?: number
          kind: string
          month: string
        }
        Update: {
          calls?: number
          dealership_id?: string
          est_credits?: number
          kind?: string
          month?: string
        }
        Relationships: [
          {
            foreignKeyName: "dave_usage_monthly_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_documents: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string
          deal_id: string
          dealership_id: string
          id: string
          kind: string
          provider: string
          sandbox: boolean
          signing_mode: string | null
          status: string
          title: string
          updated_at: string
          vault_status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by: string
          deal_id: string
          dealership_id: string
          id?: string
          kind: string
          provider?: string
          sandbox?: boolean
          signing_mode?: string | null
          status: string
          title: string
          updated_at?: string
          vault_status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string
          deal_id?: string
          dealership_id?: string
          id?: string
          kind?: string
          provider?: string
          sandbox?: boolean
          signing_mode?: string | null
          status?: string
          title?: string
          updated_at?: string
          vault_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_documents_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_pencils: {
        Row: {
          created_at: string
          created_by: string
          deal_id: string
          dealership_id: string
          id: string
          inputs: NonNullable<Json>
          label: string
          results: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          deal_id: string
          dealership_id: string
          id?: string
          inputs: NonNullable<Json>
          label: string
          results: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string
          deal_id?: string
          dealership_id?: string
          id?: string
          inputs?: NonNullable<Json>
          label?: string
          results?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "deal_pencils_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_pencils_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_stips: {
        Row: {
          created_at: string
          created_by: string
          deal_id: string
          dealership_id: string
          file_deleted_at: string | null
          file_mime: string | null
          file_path: string | null
          file_size: number | null
          id: string
          kind: string
          reject_reason: string | null
          retention_until: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          scan_status: string
          status: string
          updated_at: string
          uploaded_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          deal_id: string
          dealership_id: string
          file_deleted_at?: string | null
          file_mime?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          kind: string
          reject_reason?: string | null
          retention_until?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scan_status?: string
          status?: string
          updated_at?: string
          uploaded_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          deal_id?: string
          dealership_id?: string
          file_deleted_at?: string | null
          file_mime?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          kind?: string
          reject_reason?: string | null
          retention_until?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scan_status?: string
          status?: string
          updated_at?: string
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_stips_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_stips_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_trades: {
        Row: {
          acv: number | null
          allowance: number
          created_at: string
          created_by: string
          deal_id: string
          dealership_id: string
          description: string
          id: string
          mileage: number | null
          payoff: number
          payoff_good_through: string | null
          payoff_lender: string | null
          vin: string | null
        }
        ComputedFields: never
        Insert: {
          acv?: number | null
          allowance?: number
          created_at?: string
          created_by?: string
          deal_id: string
          dealership_id: string
          description: string
          id?: string
          mileage?: number | null
          payoff?: number
          payoff_good_through?: string | null
          payoff_lender?: string | null
          vin?: string | null
        }
        Update: {
          acv?: number | null
          allowance?: number
          created_at?: string
          created_by?: string
          deal_id?: string
          dealership_id?: string
          description?: string
          id?: string
          mileage?: number | null
          payoff?: number
          payoff_good_through?: string | null
          payoff_lender?: string | null
          vin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_trades_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_trades_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_dave_limits: {
        Row: {
          dealership_id: string
          escalation_roles: string[]
          max_discount_pct: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          escalation_roles?: string[]
          max_discount_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dealership_id?: string
          escalation_roles?: string[]
          max_discount_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dealer_dave_limits_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_deal_settings: {
        Row: {
          dealership_id: string
          disclosure: string | null
          doc_fee: number
          fee_rules: NonNullable<Json>
          jurisdiction_label: string | null
          tax_rate_pct: number
          title_reg_fee: number
          trade_reduces_tax: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          disclosure?: string | null
          doc_fee?: number
          fee_rules?: NonNullable<Json>
          jurisdiction_label?: string | null
          tax_rate_pct?: number
          title_reg_fee?: number
          trade_reduces_tax?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dealership_id?: string
          disclosure?: string | null
          doc_fee?: number
          fee_rules?: NonNullable<Json>
          jurisdiction_label?: string | null
          tax_rate_pct?: number
          title_reg_fee?: number
          trade_reduces_tax?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dealer_deal_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_inspections: {
        Row: {
          acquisition_candidate: boolean
          assessed_at: string | null
          assessment: Json | null
          auction: Json | null
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          mode: string
          notes: string
          photos: NonNullable<Json>
          trade_in_id: string | null
          updated_at: string
          vehicle: NonNullable<Json>
          vehicle_id: string | null
          vin: string
        }
        ComputedFields: never
        Insert: {
          acquisition_candidate?: boolean
          assessed_at?: string | null
          assessment?: Json | null
          auction?: Json | null
          created_at?: string
          created_by?: string
          dealership_id: string
          id: string
          mode?: string
          notes?: string
          photos?: NonNullable<Json>
          trade_in_id?: string | null
          updated_at?: string
          vehicle?: NonNullable<Json>
          vehicle_id?: string | null
          vin?: string
        }
        Update: {
          acquisition_candidate?: boolean
          assessed_at?: string | null
          assessment?: Json | null
          auction?: Json | null
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          mode?: string
          notes?: string
          photos?: NonNullable<Json>
          trade_in_id?: string | null
          updated_at?: string
          vehicle?: NonNullable<Json>
          vehicle_id?: string | null
          vin?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealer_inspections_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_inspections_trade_in_id_fkey"
            columns: ["trade_in_id"]
            isOneToOne: false
            referencedRelation: "trade_in_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_inspections_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_programs: {
        Row: {
          active: boolean
          amount: number | null
          applies_to: string | null
          apr_pct: number | null
          created_at: string
          created_by: string | null
          dealership_id: string
          details: string | null
          ends_on: string | null
          fine_print: string | null
          id: string
          kind: string
          min_credit_score: number | null
          starts_on: string | null
          term_max: number | null
          term_min: number | null
          title: string
          updated_at: string
          vehicle_condition: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount?: number | null
          applies_to?: string | null
          apr_pct?: number | null
          created_at?: string
          created_by?: string | null
          dealership_id: string
          details?: string | null
          ends_on?: string | null
          fine_print?: string | null
          id?: string
          kind: string
          min_credit_score?: number | null
          starts_on?: string | null
          term_max?: number | null
          term_min?: number | null
          title: string
          updated_at?: string
          vehicle_condition?: string
        }
        Update: {
          active?: boolean
          amount?: number | null
          applies_to?: string | null
          apr_pct?: number | null
          created_at?: string
          created_by?: string | null
          dealership_id?: string
          details?: string | null
          ends_on?: string | null
          fine_print?: string | null
          id?: string
          kind?: string
          min_credit_score?: number | null
          starts_on?: string | null
          term_max?: number | null
          term_min?: number | null
          title?: string
          updated_at?: string
          vehicle_condition?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealer_programs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_protection_products: {
        Row: {
          active: boolean
          category: string
          coverage: string | null
          created_at: string
          created_by: string | null
          dealership_id: string
          eligibility: string | null
          id: string
          mileage_limit: number | null
          name: string
          price_from: number | null
          price_to: number | null
          provider: string | null
          term_months: number | null
          updated_at: string
          vehicle_condition: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category: string
          coverage?: string | null
          created_at?: string
          created_by?: string | null
          dealership_id: string
          eligibility?: string | null
          id?: string
          mileage_limit?: number | null
          name: string
          price_from?: number | null
          price_to?: number | null
          provider?: string | null
          term_months?: number | null
          updated_at?: string
          vehicle_condition?: string
        }
        Update: {
          active?: boolean
          category?: string
          coverage?: string | null
          created_at?: string
          created_by?: string | null
          dealership_id?: string
          eligibility?: string | null
          id?: string
          mileage_limit?: number | null
          name?: string
          price_from?: number | null
          price_to?: number | null
          provider?: string | null
          term_months?: number | null
          updated_at?: string
          vehicle_condition?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealer_protection_products_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dealership_packages: {
        Row: {
          brand_key: string
          dealership_id: string
          package: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          brand_key?: string
          dealership_id: string
          package?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          brand_key?: string
          dealership_id?: string
          package?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dealership_packages_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dealerships: {
        Row: {
          assistant_name: string | null
          brand_color: string | null
          brand_palette: string | null
          created_at: string
          created_by: string
          dave_greeting: string | null
          dealer_type: string
          default_language: string
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          email: string | null
          id: string
          inventory_source: string
          lead_routing: string
          league_sport: string
          logo_url: string | null
          name: string
          onboarding_completed: boolean
          phone: string | null
          print_paper_size: string
          slug: string
          timezone: string
          trade_in_intake_enabled: boolean
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          assistant_name?: string | null
          brand_color?: string | null
          brand_palette?: string | null
          created_at?: string
          created_by: string
          dave_greeting?: string | null
          dealer_type?: string
          default_language?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          email?: string | null
          id?: string
          inventory_source?: string
          lead_routing?: string
          league_sport?: string
          logo_url?: string | null
          name: string
          onboarding_completed?: boolean
          phone?: string | null
          print_paper_size?: string
          slug: string
          timezone?: string
          trade_in_intake_enabled?: boolean
          updated_at?: string
          website?: string | null
        }
        Update: {
          assistant_name?: string | null
          brand_color?: string | null
          brand_palette?: string | null
          created_at?: string
          created_by?: string
          dave_greeting?: string | null
          dealer_type?: string
          default_language?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          email?: string | null
          id?: string
          inventory_source?: string
          lead_routing?: string
          league_sport?: string
          logo_url?: string | null
          name?: string
          onboarding_completed?: boolean
          phone?: string | null
          print_paper_size?: string
          slug?: string
          timezone?: string
          trade_in_intake_enabled?: boolean
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      deals: {
        Row: {
          approved_pencil_id: string | null
          created_at: string
          created_by: string
          customer_id: string
          dealership_id: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          status: string
          submitted_pencil_id: string | null
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_pencil_id?: string | null
          created_at?: string
          created_by?: string
          customer_id: string
          dealership_id: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          status?: string
          submitted_pencil_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          approved_pencil_id?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string
          dealership_id?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          status?: string
          submitted_pencil_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      diq_sales_access_requests: {
        Row: {
          added_by: string | null
          card_user: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          email: string
          full_name: string | null
          id: string
          note: string | null
          source: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          card_user?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          email: string
          full_name?: string | null
          id?: string
          note?: string | null
          source?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          added_by?: string | null
          card_user?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          email?: string
          full_name?: string | null
          id?: string
          note?: string | null
          source?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      diq_sales_activities: {
        Row: {
          author_id: string
          body: string | null
          call_result: string | null
          created_at: string
          follow_up_at: string | null
          id: string
          kind: string
          prospect_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body?: string | null
          call_result?: string | null
          created_at?: string
          follow_up_at?: string | null
          id?: string
          kind: string
          prospect_id: string
        }
        Update: {
          author_id?: string
          body?: string | null
          call_result?: string | null
          created_at?: string
          follow_up_at?: string | null
          id?: string
          kind?: string
          prospect_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diq_sales_activities_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "diq_sales_prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      diq_sales_appointments: {
        Row: {
          created_at: string
          created_by: string
          duration_minutes: number
          id: string
          kind: string
          notes: string | null
          prospect_id: string
          rep_id: string
          starts_at: string
          status: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          duration_minutes?: number
          id?: string
          kind: string
          notes?: string | null
          prospect_id: string
          rep_id: string
          starts_at: string
          status?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          duration_minutes?: number
          id?: string
          kind?: string
          notes?: string | null
          prospect_id?: string
          rep_id?: string
          starts_at?: string
          status?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diq_sales_appointments_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "diq_sales_prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      diq_sales_campaign_events: {
        Row: {
          actor_id: string | null
          campaign_id: string
          created_at: string
          detail: NonNullable<Json>
          email_key: string | null
          id: string
          kind: string
          message_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          campaign_id: string
          created_at?: string
          detail?: NonNullable<Json>
          email_key?: string | null
          id?: string
          kind: string
          message_id?: string | null
        }
        Update: {
          actor_id?: string | null
          campaign_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          email_key?: string | null
          id?: string
          kind?: string
          message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diq_sales_campaign_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "diq_sales_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      diq_sales_campaign_messages: {
        Row: {
          audience_version: number
          campaign_id: string
          company_name: string
          contact_id: string
          content_version: number
          created_at: string
          created_by: string
          email_key: string
          full_name: string
          id: string
          idempotency_key: string
          mode: string
          recipient_id: string
          status: string
          step: number
        }
        ComputedFields: never
        Insert: {
          audience_version: number
          campaign_id: string
          company_name: string
          contact_id: string
          content_version: number
          created_at?: string
          created_by: string
          email_key: string
          full_name: string
          id?: string
          idempotency_key: string
          mode?: string
          recipient_id: string
          status?: string
          step: number
        }
        Update: {
          audience_version?: number
          campaign_id?: string
          company_name?: string
          contact_id?: string
          content_version?: number
          created_at?: string
          created_by?: string
          email_key?: string
          full_name?: string
          id?: string
          idempotency_key?: string
          mode?: string
          recipient_id?: string
          status?: string
          step?: number
        }
        Relationships: [
          {
            foreignKeyName: "diq_sales_campaign_messages_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "diq_sales_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      diq_sales_campaign_recipients: {
        Row: {
          audience_version: number
          campaign_id: string
          category: string
          company_name: string
          contact_id: string
          country: string | null
          created_at: string
          email_key: string | null
          full_name: string
          hold_reasons: string[]
          id: string
          partner_id: string
        }
        ComputedFields: never
        Insert: {
          audience_version: number
          campaign_id: string
          category: string
          company_name: string
          contact_id: string
          country?: string | null
          created_at?: string
          email_key?: string | null
          full_name: string
          hold_reasons?: string[]
          id?: string
          partner_id: string
        }
        Update: {
          audience_version?: number
          campaign_id?: string
          category?: string
          company_name?: string
          contact_id?: string
          country?: string | null
          created_at?: string
          email_key?: string | null
          full_name?: string
          hold_reasons?: string[]
          id?: string
          partner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diq_sales_campaign_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "diq_sales_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      diq_sales_campaigns: {
        Row: {
          approved_at: string | null
          approved_audience_version: number | null
          approved_by: string | null
          approved_content_version: number | null
          approved_snapshot: Json | null
          audience_version: number
          batch_cap: number
          body: string
          content_version: number
          created_at: string
          created_by: string
          followup_body: string
          followup_subject: string
          id: string
          name: string
          owner_id: string
          postal_address: string
          reply_to: string
          schedule_note: string
          segment: NonNullable<Json>
          sender_email: string
          sender_name: string
          status: string
          subject: string
          submitted_at: string | null
          submitted_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_audience_version?: number | null
          approved_by?: string | null
          approved_content_version?: number | null
          approved_snapshot?: Json | null
          audience_version?: number
          batch_cap?: number
          body?: string
          content_version?: number
          created_at?: string
          created_by: string
          followup_body?: string
          followup_subject?: string
          id?: string
          name: string
          owner_id: string
          postal_address?: string
          reply_to?: string
          schedule_note?: string
          segment?: NonNullable<Json>
          sender_email?: string
          sender_name?: string
          status?: string
          subject?: string
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_audience_version?: number | null
          approved_by?: string | null
          approved_content_version?: number | null
          approved_snapshot?: Json | null
          audience_version?: number
          batch_cap?: number
          body?: string
          content_version?: number
          created_at?: string
          created_by?: string
          followup_body?: string
          followup_subject?: string
          id?: string
          name?: string
          owner_id?: string
          postal_address?: string
          reply_to?: string
          schedule_note?: string
          segment?: NonNullable<Json>
          sender_email?: string
          sender_name?: string
          status?: string
          subject?: string
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      diq_sales_card_assignments: {
        Row: {
          card_user: string
          changed_by: string
          created_at: string
          from_rep: string | null
          id: string
          reason: string | null
          to_rep: string
        }
        ComputedFields: never
        Insert: {
          card_user: string
          changed_by: string
          created_at?: string
          from_rep?: string | null
          id?: string
          reason?: string | null
          to_rep: string
        }
        Update: {
          card_user?: string
          changed_by?: string
          created_at?: string
          from_rep?: string | null
          id?: string
          reason?: string | null
          to_rep?: string
        }
        Relationships: []
      }
      diq_sales_card_events: {
        Row: {
          card_user: string
          created_at: string
          id: string
          kind: string
          visitor: string
        }
        ComputedFields: never
        Insert: {
          card_user: string
          created_at?: string
          id?: string
          kind: string
          visitor: string
        }
        Update: {
          card_user?: string
          created_at?: string
          id?: string
          kind?: string
          visitor?: string
        }
        Relationships: []
      }
      diq_sales_cards: {
        Row: {
          active: boolean
          assigned_rep: string | null
          avatar_path: string | null
          awaiting_first_link: boolean
          bio: string | null
          bio_es: string | null
          created_at: string
          display_name: string
          email: string | null
          linked_user_id: string | null
          managed_by: string | null
          phone: string | null
          title: string | null
          token: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          assigned_rep?: string | null
          avatar_path?: string | null
          awaiting_first_link?: boolean
          bio?: string | null
          bio_es?: string | null
          created_at?: string
          display_name: string
          email?: string | null
          linked_user_id?: string | null
          managed_by?: string | null
          phone?: string | null
          title?: string | null
          token?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          assigned_rep?: string | null
          avatar_path?: string | null
          awaiting_first_link?: boolean
          bio?: string | null
          bio_es?: string | null
          created_at?: string
          display_name?: string
          email?: string | null
          linked_user_id?: string | null
          managed_by?: string | null
          phone?: string | null
          title?: string | null
          token?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      diq_sales_drafts: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          prospect_id: string
          purpose: string
          source: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body?: string
          created_at?: string
          id?: string
          prospect_id: string
          purpose: string
          source?: string
          subject?: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          prospect_id?: string
          purpose?: string
          source?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diq_sales_drafts_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "diq_sales_prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      diq_sales_partner_contacts: {
        Row: {
          country: string | null
          country_reviewed: boolean
          created_at: string
          created_by: string
          do_not_contact: boolean
          eligibility: string
          email: string | null
          email_key: string | null
          full_name: string
          id: string
          partner_id: string
          permission: string
          phone: string | null
          role_title: string | null
          source: string
          source_date: string | null
          source_note: string | null
          updated_at: string
          verification: string
          diq_sales_contact_holds: string[] | null
        }
        ComputedFields: "diq_sales_contact_holds"
        Insert: {
          country?: string | null
          country_reviewed?: boolean
          created_at?: string
          created_by: string
          do_not_contact?: boolean
          eligibility?: string
          email?: string | null
          email_key?: never
          full_name: string
          id?: string
          partner_id: string
          permission?: string
          phone?: string | null
          role_title?: string | null
          source?: string
          source_date?: string | null
          source_note?: string | null
          updated_at?: string
          verification?: string
        }
        Update: {
          country?: string | null
          country_reviewed?: boolean
          created_at?: string
          created_by?: string
          do_not_contact?: boolean
          eligibility?: string
          email?: string | null
          email_key?: never
          full_name?: string
          id?: string
          partner_id?: string
          permission?: string
          phone?: string | null
          role_title?: string | null
          source?: string
          source_date?: string | null
          source_note?: string | null
          updated_at?: string
          verification?: string
        }
        Relationships: [
          {
            foreignKeyName: "diq_sales_partner_contacts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "diq_sales_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      diq_sales_partners: {
        Row: {
          catalog_key: string | null
          category: string
          created_at: string
          created_by: string
          domain: string | null
          family_note: string | null
          hq_location: string | null
          id: string
          name: string
          name_key: string
          next_step: string | null
          next_step_at: string | null
          notes: string | null
          owner_id: string | null
          region: string
          size_tier: string
          source: string
          source_date: string
          source_note: string | null
          stage: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          catalog_key?: string | null
          category?: string
          created_at?: string
          created_by: string
          domain?: string | null
          family_note?: string | null
          hq_location?: string | null
          id?: string
          name: string
          name_key: string
          next_step?: string | null
          next_step_at?: string | null
          notes?: string | null
          owner_id?: string | null
          region?: string
          size_tier?: string
          source: string
          source_date?: string
          source_note?: string | null
          stage?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          catalog_key?: string | null
          category?: string
          created_at?: string
          created_by?: string
          domain?: string | null
          family_note?: string | null
          hq_location?: string | null
          id?: string
          name?: string
          name_key?: string
          next_step?: string | null
          next_step_at?: string | null
          notes?: string | null
          owner_id?: string | null
          region?: string
          size_tier?: string
          source?: string
          source_date?: string
          source_note?: string | null
          stage?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      diq_sales_prospects: {
        Row: {
          address_line: string | null
          assigned_rep: string | null
          city: string | null
          company_type: string
          contact_name: string | null
          contact_title: string | null
          created_at: string
          created_by: string
          dealership_kind: string
          email: string | null
          group_name: string | null
          id: string
          next_follow_up_at: string | null
          phone: string | null
          source_provider: string | null
          source_reference: string | null
          stage: string
          state: string | null
          store_name: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address_line?: string | null
          assigned_rep?: string | null
          city?: string | null
          company_type?: string
          contact_name?: string | null
          contact_title?: string | null
          created_at?: string
          created_by: string
          dealership_kind?: string
          email?: string | null
          group_name?: string | null
          id?: string
          next_follow_up_at?: string | null
          phone?: string | null
          source_provider?: string | null
          source_reference?: string | null
          stage?: string
          state?: string | null
          store_name: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          address_line?: string | null
          assigned_rep?: string | null
          city?: string | null
          company_type?: string
          contact_name?: string | null
          contact_title?: string | null
          created_at?: string
          created_by?: string
          dealership_kind?: string
          email?: string | null
          group_name?: string | null
          id?: string
          next_follow_up_at?: string | null
          phone?: string | null
          source_provider?: string | null
          source_reference?: string | null
          stage?: string
          state?: string | null
          store_name?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      diq_sales_staff: {
        Row: {
          active: boolean
          created_at: string
          email: string
          granted_by: string
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          granted_by: string
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          granted_by?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      diq_sales_staff_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          role: string | null
          target_email: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          role?: string | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          role?: string | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      diq_sales_suppressions: {
        Row: {
          campaign_id: string | null
          created_at: string
          created_by: string
          email_key: string
          id: string
          note: string | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          created_at?: string
          created_by: string
          email_key: string
          id?: string
          note?: string | null
          reason: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          created_by?: string
          email_key?: string
          id?: string
          note?: string | null
          reason?: string
        }
        Relationships: []
      }
      feed_daily_policies: {
        Row: {
          add_new: boolean
          auto_approve: boolean
          dealership_id: string
          enabled: boolean
          flag_missing: boolean
          last_error: string | null
          last_hash: string | null
          last_import_id: string | null
          last_success_at: string | null
          owner_id: string
          photos: string
          present_available: boolean
          source_id: string
          update_mileage: boolean
          update_price: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          add_new?: boolean
          auto_approve?: boolean
          dealership_id: string
          enabled?: boolean
          flag_missing?: boolean
          last_error?: string | null
          last_hash?: string | null
          last_import_id?: string | null
          last_success_at?: string | null
          owner_id: string
          photos?: string
          present_available?: boolean
          source_id: string
          update_mileage?: boolean
          update_price?: boolean
          updated_at?: string
        }
        Update: {
          add_new?: boolean
          auto_approve?: boolean
          dealership_id?: string
          enabled?: boolean
          flag_missing?: boolean
          last_error?: string | null
          last_hash?: string | null
          last_import_id?: string | null
          last_success_at?: string | null
          owner_id?: string
          photos?: string
          present_available?: boolean
          source_id?: string
          update_mileage?: boolean
          update_price?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_daily_policies_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_daily_policies_last_import_id_fkey"
            columns: ["last_import_id"]
            isOneToOne: false
            referencedRelation: "inventory_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_daily_policies_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: true
            referencedRelation: "feed_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_delivery_receipts: {
        Row: {
          attempts: number
          bytes: number
          content_sha256: string
          created_at: string
          dealership_id: string
          delivery_id: string
          id: string
          import_id: string | null
          last_error: string | null
          lease_expires_at: string | null
          lease_token: string | null
          object_path: string
          processing_started_at: string | null
          received_at: string
          retry_after: string | null
          review: NonNullable<Json>
          source_id: string
          source_modified_at: string
          status: string
          stored_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          bytes: number
          content_sha256: string
          created_at?: string
          dealership_id: string
          delivery_id: string
          id?: string
          import_id?: string | null
          last_error?: string | null
          lease_expires_at?: string | null
          lease_token?: string | null
          object_path: string
          processing_started_at?: string | null
          received_at?: string
          retry_after?: string | null
          review?: NonNullable<Json>
          source_id: string
          source_modified_at: string
          status?: string
          stored_at?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          bytes?: number
          content_sha256?: string
          created_at?: string
          dealership_id?: string
          delivery_id?: string
          id?: string
          import_id?: string | null
          last_error?: string | null
          lease_expires_at?: string | null
          lease_token?: string | null
          object_path?: string
          processing_started_at?: string | null
          received_at?: string
          retry_after?: string | null
          review?: NonNullable<Json>
          source_id?: string
          source_modified_at?: string
          status?: string
          stored_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_delivery_receipts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_delivery_receipts_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "inventory_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_delivery_receipts_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "feed_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_runs: {
        Row: {
          content_sha256: string | null
          dealership_id: string
          detected_format: string | null
          diagnosis: string | null
          error: string | null
          error_rows: number | null
          finished_at: string | null
          id: string
          import_id: string | null
          source_id: string
          started_at: string
          status: string
          total_rows: number | null
          trigger: string
          valid_rows: number | null
        }
        ComputedFields: never
        Insert: {
          content_sha256?: string | null
          dealership_id: string
          detected_format?: string | null
          diagnosis?: string | null
          error?: string | null
          error_rows?: number | null
          finished_at?: string | null
          id?: string
          import_id?: string | null
          source_id: string
          started_at?: string
          status?: string
          total_rows?: number | null
          trigger: string
          valid_rows?: number | null
        }
        Update: {
          content_sha256?: string | null
          dealership_id?: string
          detected_format?: string | null
          diagnosis?: string | null
          error?: string | null
          error_rows?: number | null
          finished_at?: string | null
          id?: string
          import_id?: string | null
          source_id?: string
          started_at?: string
          status?: string
          total_rows?: number | null
          trigger?: string
          valid_rows?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "feed_runs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_runs_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "inventory_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_runs_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "feed_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_source_activation: {
        Row: {
          activated_at: string | null
          activated_by: string | null
          active: boolean
          consent_confirmed: boolean
          created_at: string
          dealership_id: string
          file_name: string
          format: string
          full_snapshot_confirmed: boolean
          header_sha256: string
          headers: NonNullable<Json>
          image_column: string
          mapping: NonNullable<Json>
          max_missing_percent: number
          min_rows: number
          photos_authorized: boolean
          provider: string
          provider_dealer_id: string
          reviewed_at: string
          reviewed_by: string
          source_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          activated_by?: string | null
          active?: boolean
          consent_confirmed?: boolean
          created_at?: string
          dealership_id: string
          file_name: string
          format?: string
          full_snapshot_confirmed?: boolean
          header_sha256: string
          headers: NonNullable<Json>
          image_column?: string
          mapping?: NonNullable<Json>
          max_missing_percent?: number
          min_rows?: number
          photos_authorized?: boolean
          provider: string
          provider_dealer_id: string
          reviewed_at?: string
          reviewed_by: string
          source_id: string
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          activated_by?: string | null
          active?: boolean
          consent_confirmed?: boolean
          created_at?: string
          dealership_id?: string
          file_name?: string
          format?: string
          full_snapshot_confirmed?: boolean
          header_sha256?: string
          headers?: NonNullable<Json>
          image_column?: string
          mapping?: NonNullable<Json>
          max_missing_percent?: number
          min_rows?: number
          photos_authorized?: boolean
          provider?: string
          provider_dealer_id?: string
          reviewed_at?: string
          reviewed_by?: string
          source_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_source_activation_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_source_activation_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: true
            referencedRelation: "feed_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_source_secrets: {
        Row: {
          credential: string | null
          source_id: string
          updated_at: string
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          credential?: string | null
          source_id: string
          updated_at?: string
          webhook_secret?: string | null
        }
        Update: {
          credential?: string | null
          source_id?: string
          updated_at?: string
          webhook_secret?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feed_source_secrets_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: true
            referencedRelation: "feed_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_sources: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          auth_header_name: string | null
          auth_type: string
          consecutive_failures: number
          created_at: string
          created_by: string
          dealership_id: string
          format: string
          has_credential: boolean
          has_webhook_secret: boolean
          id: string
          import_mode: string
          last_error: string | null
          last_run_at: string | null
          last_success_at: string | null
          location_id: string | null
          mapping: NonNullable<Json>
          name: string
          next_run_at: string | null
          provider: string
          schedule_minutes: number
          sftp_config: NonNullable<Json>
          status: string
          transport: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          auth_header_name?: string | null
          auth_type?: string
          consecutive_failures?: number
          created_at?: string
          created_by?: string
          dealership_id: string
          format?: string
          has_credential?: boolean
          has_webhook_secret?: boolean
          id?: string
          import_mode?: string
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
          location_id?: string | null
          mapping?: NonNullable<Json>
          name: string
          next_run_at?: string | null
          provider: string
          schedule_minutes?: number
          sftp_config?: NonNullable<Json>
          status?: string
          transport: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          auth_header_name?: string | null
          auth_type?: string
          consecutive_failures?: number
          created_at?: string
          created_by?: string
          dealership_id?: string
          format?: string
          has_credential?: boolean
          has_webhook_secret?: boolean
          id?: string
          import_mode?: string
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
          location_id?: string | null
          mapping?: NonNullable<Json>
          name?: string
          next_run_at?: string | null
          provider?: string
          schedule_minutes?: number
          sftp_config?: NonNullable<Json>
          status?: string
          transport?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feed_sources_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_sources_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_webhook_deliveries: {
        Row: {
          delivery_id: string
          received_at: string
          source_id: string
        }
        ComputedFields: never
        Insert: {
          delivery_id: string
          received_at?: string
          source_id: string
        }
        Update: {
          delivery_id?: string
          received_at?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_webhook_deliveries_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "feed_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_cadences: {
        Row: {
          active: boolean
          created_at: string
          dealership_id: string
          id: string
          name: string
          steps: NonNullable<Json>
          trigger_kind: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          dealership_id: string
          id?: string
          name: string
          steps?: NonNullable<Json>
          trigger_kind: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          dealership_id?: string
          id?: string
          name?: string
          steps?: NonNullable<Json>
          trigger_kind?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "followup_cadences_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_change_requests: {
        Row: {
          created_at: string
          customer_id: string
          dealership_id: string
          id: string
          request: string
          requested_by: string
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          dealership_id: string
          id?: string
          request: string
          requested_by: string
          resolved_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          dealership_id?: string
          id?: string
          request?: string
          requested_by?: string
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_change_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_change_requests_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_consents: {
        Row: {
          channel: string
          created_at: string
          customer_id: string
          dealership_id: string
          id: string
          recorded_by: string | null
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          customer_id: string
          dealership_id: string
          id?: string
          recorded_by?: string | null
          source: string
          status: string
        }
        Update: {
          channel?: string
          created_at?: string
          customer_id?: string
          dealership_id?: string
          id?: string
          recorded_by?: string | null
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_consents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_consents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_enrollments: {
        Row: {
          cadence_id: string
          created_by: string
          customer_id: string
          dealership_id: string
          id: string
          started_at: string
          status: string
          stop_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cadence_id: string
          created_by: string
          customer_id: string
          dealership_id: string
          id?: string
          started_at?: string
          status?: string
          stop_reason?: string | null
          updated_at?: string
        }
        Update: {
          cadence_id?: string
          created_by?: string
          customer_id?: string
          dealership_id?: string
          id?: string
          started_at?: string
          status?: string
          stop_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_enrollments_cadence_id_fkey"
            columns: ["cadence_id"]
            isOneToOne: false
            referencedRelation: "followup_cadences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_enrollments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_enrollments_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_settings: {
        Row: {
          business_end: string
          business_start: string
          dealership_id: string
          max_touches_per_week: number
          paused: boolean
          quiet_end: string
          quiet_start: string
          reps_can_pause: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          business_end?: string
          business_start?: string
          dealership_id: string
          max_touches_per_week?: number
          paused?: boolean
          quiet_end?: string
          quiet_start?: string
          reps_can_pause?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          business_end?: string
          business_start?: string
          dealership_id?: string
          max_touches_per_week?: number
          paused?: boolean
          quiet_end?: string
          quiet_start?: string
          reps_can_pause?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "followup_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_templates: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          body: string
          channel: string
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          name: string
          status: string
          subject: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          body: string
          channel: string
          created_at?: string
          created_by: string
          dealership_id: string
          id?: string
          name: string
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          body?: string
          channel?: string
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          name?: string
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_templates_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_touches: {
        Row: {
          attempts: number
          body_preview: string | null
          channel: string
          created_at: string
          customer_id: string
          dealership_id: string
          enrollment_id: string
          id: string
          idempotency_key: string
          last_attempt_at: string | null
          provider_message_id: string | null
          reason: string | null
          scheduled_for: string
          status: string
          step_index: number
          template_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body_preview?: string | null
          channel: string
          created_at?: string
          customer_id: string
          dealership_id: string
          enrollment_id: string
          id?: string
          idempotency_key: string
          last_attempt_at?: string | null
          provider_message_id?: string | null
          reason?: string | null
          scheduled_for: string
          status?: string
          step_index: number
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          body_preview?: string | null
          channel?: string
          created_at?: string
          customer_id?: string
          dealership_id?: string
          enrollment_id?: string
          id?: string
          idempotency_key?: string
          last_attempt_at?: string | null
          provider_message_id?: string | null
          reason?: string | null
          scheduled_for?: string
          status?: string
          step_index?: number
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_touches_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_touches_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_touches_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "followup_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_touches_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "followup_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      garage_export_grants: {
        Row: {
          code_challenge: string
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          include_notes: boolean
          item_ids: string[]
          outcome: string | null
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_challenge: string
          code_hash: string
          created_at?: string
          expires_at?: string
          id?: string
          include_notes?: boolean
          item_ids: string[]
          outcome?: string | null
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_challenge?: string
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          include_notes?: boolean
          item_ids?: string[]
          outcome?: string | null
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      geo_cache: {
        Row: {
          created_at: string
          key: string
          label: string | null
          lat: number | null
          lng: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          label?: string | null
          lat?: number | null
          lng?: number | null
          status?: string
        }
        Update: {
          created_at?: string
          key?: string
          label?: string | null
          lat?: number | null
          lng?: number | null
          status?: string
        }
        Relationships: []
      }
      hs36_invitations: {
        Row: {
          channel: string
          created_at: string
          customer_id: string
          deal_id: string | null
          dealership_id: string
          delivery_status: string
          expires_at: string
          gift_months: number
          hs36_link_id: string | null
          hs36_sync_status: string
          id: string
          invited_by: string
          marketplace_clicks: number
          responded_at: string | null
          share_documents: boolean
          share_photos: boolean
          share_vehicle: boolean
          share_with_dealer: boolean
          sharing_revoked_at: string | null
          status: string
          token_hash: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          customer_id: string
          deal_id?: string | null
          dealership_id: string
          delivery_status?: string
          expires_at: string
          gift_months?: number
          hs36_link_id?: string | null
          hs36_sync_status?: string
          id?: string
          invited_by: string
          marketplace_clicks?: number
          responded_at?: string | null
          share_documents?: boolean
          share_photos?: boolean
          share_vehicle?: boolean
          share_with_dealer?: boolean
          sharing_revoked_at?: string | null
          status?: string
          token_hash: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          customer_id?: string
          deal_id?: string | null
          dealership_id?: string
          delivery_status?: string
          expires_at?: string
          gift_months?: number
          hs36_link_id?: string | null
          hs36_sync_status?: string
          id?: string
          invited_by?: string
          marketplace_clicks?: number
          responded_at?: string | null
          share_documents?: boolean
          share_photos?: boolean
          share_vehicle?: boolean
          share_with_dealer?: boolean
          sharing_revoked_at?: string | null
          status?: string
          token_hash?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hs36_invitations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hs36_invitations_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hs36_invitations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hs36_invitations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      hs36_programs: {
        Row: {
          dealership_id: string
          eligible_stages: string[]
          enabled: boolean
          gift_commercially_approved: boolean
          gift_months: number
          gift_roles: Database["public"]["Enums"]["dealership_role"][]
          invite_days: number
          updated_at: string
          updated_by: string | null
          welcome_note: string
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          eligible_stages?: string[]
          enabled?: boolean
          gift_commercially_approved?: boolean
          gift_months?: number
          gift_roles?: Database["public"]["Enums"]["dealership_role"][]
          invite_days?: number
          updated_at?: string
          updated_by?: string | null
          welcome_note?: string
        }
        Update: {
          dealership_id?: string
          eligible_stages?: string[]
          enabled?: boolean
          gift_commercially_approved?: boolean
          gift_months?: number
          gift_roles?: Database["public"]["Enums"]["dealership_role"][]
          invite_days?: number
          updated_at?: string
          updated_by?: string | null
          welcome_note?: string
        }
        Relationships: [
          {
            foreignKeyName: "hs36_programs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_conflicts: {
        Row: {
          created_at: string
          dealership_id: string
          id: string
          import_id: string
          kind: string
          other_vehicle_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          row_data: NonNullable<Json>
          row_number: number | null
          status: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dealership_id: string
          id?: string
          import_id: string
          kind: string
          other_vehicle_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          row_data?: NonNullable<Json>
          row_number?: number | null
          status?: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          dealership_id?: string
          id?: string
          import_id?: string
          kind?: string
          other_vehicle_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          row_data?: NonNullable<Json>
          row_number?: number | null
          status?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_conflicts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_conflicts_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "inventory_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_conflicts_other_vehicle_id_fkey"
            columns: ["other_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_conflicts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_imports: {
        Row: {
          conflict_count: number
          created_at: string
          created_by: string
          created_count: number
          dealership_id: string
          error_rows: number
          errors: NonNullable<Json>
          file_name: string | null
          file_sha256: string | null
          id: string
          location_id: string | null
          mapping: NonNullable<Json>
          missing_flagged_count: number
          mode: string
          source: string
          status: string
          total_rows: number
          unchanged_count: number
          updated_count: number
          valid_rows: number
          warning: string | null
        }
        ComputedFields: never
        Insert: {
          conflict_count?: number
          created_at?: string
          created_by: string
          created_count?: number
          dealership_id: string
          error_rows?: number
          errors?: NonNullable<Json>
          file_name?: string | null
          file_sha256?: string | null
          id?: string
          location_id?: string | null
          mapping?: NonNullable<Json>
          missing_flagged_count?: number
          mode: string
          source?: string
          status: string
          total_rows?: number
          unchanged_count?: number
          updated_count?: number
          valid_rows?: number
          warning?: string | null
        }
        Update: {
          conflict_count?: number
          created_at?: string
          created_by?: string
          created_count?: number
          dealership_id?: string
          error_rows?: number
          errors?: NonNullable<Json>
          file_name?: string | null
          file_sha256?: string | null
          id?: string
          location_id?: string | null
          mapping?: NonNullable<Json>
          missing_flagged_count?: number
          mode?: string
          source?: string
          status?: string
          total_rows?: number
          unchanged_count?: number
          updated_count?: number
          valid_rows?: number
          warning?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_imports_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_imports_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          dealership_id: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          location_id: string | null
          role: Database["public"]["Enums"]["dealership_role"]
          source: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          dealership_id: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          location_id?: string | null
          role: Database["public"]["Enums"]["dealership_role"]
          source?: string | null
          token?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          dealership_id?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          location_id?: string | null
          role?: Database["public"]["Enums"]["dealership_role"]
          source?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      league_entries: {
        Row: {
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          kind: string
          local_day: string
          note: string | null
          quantity: number
          source_ref: string
          user_id: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          dealership_id: string
          id?: string
          kind: string
          local_day: string
          note?: string | null
          quantity?: number
          source_ref: string
          user_id: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          kind?: string
          local_day?: string
          note?: string | null
          quantity?: number
          source_ref?: string
          user_id?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_entries_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      league_helmets: {
        Row: {
          dealership_id: string
          grill: string
          logo_path: string | null
          shell: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          grill: string
          logo_path?: string | null
          shell: string
          updated_at?: string
          user_id: string
        }
        Update: {
          dealership_id?: string
          grill?: string
          logo_path?: string | null
          shell?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_helmets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      league_matchups: {
        Row: {
          away_points: number | null
          away_user: string | null
          bye_beaten: boolean | null
          bye_target: number | null
          dealership_id: string
          home_points: number | null
          home_user: string
          id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          away_points?: number | null
          away_user?: string | null
          bye_beaten?: boolean | null
          bye_target?: number | null
          dealership_id: string
          home_points?: number | null
          home_user: string
          id?: string
          week_start: string
        }
        Update: {
          away_points?: number | null
          away_user?: string | null
          bye_beaten?: boolean | null
          bye_target?: number | null
          dealership_id?: string
          home_points?: number | null
          home_user?: string
          id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_matchups_dealership_id_week_start_fkey"
            columns: ["dealership_id", "week_start"]
            isOneToOne: false
            referencedRelation: "league_weeks"
            referencedColumns: ["dealership_id", "week_start"]
          },
        ]
      }
      league_scores: {
        Row: {
          dealership_id: string
          points: number
          stats: NonNullable<Json>
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          points: number
          stats: NonNullable<Json>
          user_id: string
          week_start: string
        }
        Update: {
          dealership_id?: string
          points?: number
          stats?: NonNullable<Json>
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_scores_dealership_id_week_start_fkey"
            columns: ["dealership_id", "week_start"]
            isOneToOne: false
            referencedRelation: "league_weeks"
            referencedColumns: ["dealership_id", "week_start"]
          },
        ]
      }
      league_weeks: {
        Row: {
          created_at: string
          dealership_id: string
          finalized_at: string | null
          finalized_by: string | null
          roster: string[]
          round_index: number
          sport: string
          status: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dealership_id: string
          finalized_at?: string | null
          finalized_by?: string | null
          roster: string[]
          round_index: number
          sport?: string
          status?: string
          week_start: string
        }
        Update: {
          created_at?: string
          dealership_id?: string
          finalized_at?: string | null
          finalized_by?: string | null
          roster?: string[]
          round_index?: number
          sport?: string
          status?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_weeks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      lenders: {
        Row: {
          active: boolean
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          integration_status: string
          lender_type: string
          name: string
          program_notes: string | null
          submission_channel: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string
          dealership_id: string
          id?: string
          integration_status?: string
          lender_type?: string
          name: string
          program_notes?: string | null
          submission_channel?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          integration_status?: string
          lender_type?: string
          name?: string
          program_notes?: string | null
          submission_channel?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lenders_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          business_hours: NonNullable<Json>
          city: string | null
          created_at: string
          dealership_id: string
          id: string
          name: string
          phone: string | null
          postal_code: string | null
          state: string | null
          timezone: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          business_hours?: NonNullable<Json>
          city?: string | null
          created_at?: string
          dealership_id: string
          id?: string
          name: string
          phone?: string | null
          postal_code?: string | null
          state?: string | null
          timezone?: string
        }
        Update: {
          address?: string | null
          business_hours?: NonNullable<Json>
          city?: string | null
          created_at?: string
          dealership_id?: string
          id?: string
          name?: string
          phone?: string | null
          postal_code?: string | null
          state?: string | null
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_guest_events: {
        Row: {
          created_at: string
          dealership_id: string
          detail: NonNullable<Json>
          id: number
          kind: string
          session_id: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dealership_id: string
          detail?: NonNullable<Json>
          id?: never
          kind: string
          session_id: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          dealership_id?: string
          detail?: NonNullable<Json>
          id?: never
          kind?: string
          session_id?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lot_guest_events_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_guest_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "lot_guest_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_guest_sessions: {
        Row: {
          card_id: string | null
          conversation_id: string | null
          customer_id: string | null
          dealership_id: string
          device_expires_at: string | null
          device_hash: string | null
          engaged_ms: number
          first_vehicle_id: string | null
          gate_shown_at: string | null
          id: string
          identified_at: string | null
          language: string
          last_seen_at: string
          last_vehicle_id: string | null
          questions: number
          salesperson_id: string | null
          salesperson_requested_at: string | null
          secret_hash: string
          sign_id: string | null
          source: string
          started_at: string
          vehicles_viewed: number
          verified_user_id: string | null
          visit_number: number
        }
        ComputedFields: never
        Insert: {
          card_id?: string | null
          conversation_id?: string | null
          customer_id?: string | null
          dealership_id: string
          device_expires_at?: string | null
          device_hash?: string | null
          engaged_ms?: number
          first_vehicle_id?: string | null
          gate_shown_at?: string | null
          id?: string
          identified_at?: string | null
          language?: string
          last_seen_at?: string
          last_vehicle_id?: string | null
          questions?: number
          salesperson_id?: string | null
          salesperson_requested_at?: string | null
          secret_hash: string
          sign_id?: string | null
          source: string
          started_at?: string
          vehicles_viewed?: number
          verified_user_id?: string | null
          visit_number?: number
        }
        Update: {
          card_id?: string | null
          conversation_id?: string | null
          customer_id?: string | null
          dealership_id?: string
          device_expires_at?: string | null
          device_hash?: string | null
          engaged_ms?: number
          first_vehicle_id?: string | null
          gate_shown_at?: string | null
          id?: string
          identified_at?: string | null
          language?: string
          last_seen_at?: string
          last_vehicle_id?: string | null
          questions?: number
          salesperson_id?: string | null
          salesperson_requested_at?: string | null
          secret_hash?: string
          sign_id?: string | null
          source?: string
          started_at?: string
          vehicles_viewed?: number
          verified_user_id?: string | null
          visit_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "lot_guest_sessions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_guest_sessions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_guest_settings: {
        Row: {
          dealership_id: string
          limits: NonNullable<Json>
          mode: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          limits?: NonNullable<Json>
          mode?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dealership_id?: string
          limits?: NonNullable<Json>
          mode?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lot_guest_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_accounts: {
        Row: {
          allowed: boolean
          channel: string
          connection_status: string
          created_at: string
          created_by: string
          dealership_id: string
          display_name: string
          handle_or_url: string | null
          id: string
          owner_user_id: string | null
          scope: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          channel: string
          connection_status?: string
          created_at?: string
          created_by: string
          dealership_id: string
          display_name: string
          handle_or_url?: string | null
          id?: string
          owner_user_id?: string | null
          scope: string
        }
        Update: {
          allowed?: boolean
          channel?: string
          connection_status?: string
          created_at?: string
          created_by?: string
          dealership_id?: string
          display_name?: string
          handle_or_url?: string | null
          id?: string
          owner_user_id?: string | null
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_accounts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_chat_messages: {
        Row: {
          body: string
          created_at: string
          dealership_id: string
          id: string
          proposals: NonNullable<Json>
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          dealership_id: string
          id?: string
          proposals?: NonNullable<Json>
          role: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dealership_id?: string
          id?: string
          proposals?: NonNullable<Json>
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_chat_messages_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_post_versions: {
        Row: {
          changed_by: string | null
          created_at: string
          dealership_id: string
          id: string
          note: string | null
          post_id: string
          snapshot: NonNullable<Json>
          status: string
          version: number
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          dealership_id: string
          id?: string
          note?: string | null
          post_id: string
          snapshot: NonNullable<Json>
          status: string
          version: number
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          dealership_id?: string
          id?: string
          note?: string | null
          post_id?: string
          snapshot?: NonNullable<Json>
          status?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "marketing_post_versions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_post_versions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "marketing_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_posts: {
        Row: {
          account_id: string | null
          ai_generated: boolean
          author_id: string
          body: string
          channel: string
          created_at: string
          dealership_id: string
          decided_at: string | null
          decided_by: string | null
          failure_reason: string | null
          guard_flags: NonNullable<Json>
          hashtags: string[]
          id: string
          media_concept: string
          photo_ids: string[]
          promotion_id: string | null
          publish_method: string | null
          published_at: string | null
          published_by: string | null
          published_url: string | null
          rejection_reason: string | null
          scheduled_for: string | null
          scope: string
          status: string
          submitted_at: string | null
          title: string
          updated_at: string
          vehicle_ids: string[]
          version: number
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          ai_generated?: boolean
          author_id: string
          body: string
          channel: string
          created_at?: string
          dealership_id: string
          decided_at?: string | null
          decided_by?: string | null
          failure_reason?: string | null
          guard_flags?: NonNullable<Json>
          hashtags?: string[]
          id?: string
          media_concept?: string
          photo_ids?: string[]
          promotion_id?: string | null
          publish_method?: string | null
          published_at?: string | null
          published_by?: string | null
          published_url?: string | null
          rejection_reason?: string | null
          scheduled_for?: string | null
          scope?: string
          status?: string
          submitted_at?: string | null
          title?: string
          updated_at?: string
          vehicle_ids?: string[]
          version?: number
        }
        Update: {
          account_id?: string | null
          ai_generated?: boolean
          author_id?: string
          body?: string
          channel?: string
          created_at?: string
          dealership_id?: string
          decided_at?: string | null
          decided_by?: string | null
          failure_reason?: string | null
          guard_flags?: NonNullable<Json>
          hashtags?: string[]
          id?: string
          media_concept?: string
          photo_ids?: string[]
          promotion_id?: string | null
          publish_method?: string | null
          published_at?: string | null
          published_by?: string | null
          published_url?: string | null
          rejection_reason?: string | null
          scheduled_for?: string | null
          scope?: string
          status?: string
          submitted_at?: string | null
          title?: string
          updated_at?: string
          vehicle_ids?: string[]
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "marketing_posts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "marketing_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_posts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_posts_promotion_id_fkey"
            columns: ["promotion_id"]
            isOneToOne: false
            referencedRelation: "marketing_promotions"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_promotions: {
        Row: {
          approved: boolean
          created_at: string
          created_by: string
          dealership_id: string
          details: string
          disclaimer: string
          ends_on: string | null
          id: string
          starts_on: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          created_at?: string
          created_by: string
          dealership_id: string
          details?: string
          disclaimer?: string
          ends_on?: string | null
          id?: string
          starts_on?: string | null
          title: string
        }
        Update: {
          approved?: boolean
          created_at?: string
          created_by?: string
          dealership_id?: string
          details?: string
          disclaimer?: string
          ends_on?: string | null
          id?: string
          starts_on?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_promotions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_settings: {
        Row: {
          allowed_channels: string[]
          banned_phrases: string[]
          brand_guidelines: string
          dealership_id: string
          official_requires_manager: boolean
          posting_end: string
          posting_start: string
          rep_self_approve_personal: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allowed_channels?: string[]
          banned_phrases?: string[]
          brand_guidelines?: string
          dealership_id: string
          official_requires_manager?: boolean
          posting_end?: string
          posting_start?: string
          rep_self_approve_personal?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allowed_channels?: string[]
          banned_phrases?: string[]
          brand_guidelines?: string
          dealership_id?: string
          official_requires_manager?: boolean
          posting_end?: string
          posting_start?: string
          rep_self_approve_personal?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          active: boolean
          created_at: string
          dealership_id: string
          id: string
          location_id: string | null
          platform_granted: boolean
          removed_at: string | null
          role: Database["public"]["Enums"]["dealership_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          dealership_id: string
          id?: string
          location_id?: string | null
          platform_granted?: boolean
          removed_at?: string | null
          role: Database["public"]["Enums"]["dealership_role"]
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          dealership_id?: string
          id?: string
          location_id?: string | null
          platform_granted?: boolean
          removed_at?: string | null
          role?: Database["public"]["Enums"]["dealership_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      my_game_plans: {
        Row: {
          day: string
          dealership_id: string
          generated_at: string
          items: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          dealership_id: string
          generated_at?: string
          items?: NonNullable<Json>
          user_id?: string
        }
        Update: {
          day?: string
          dealership_id?: string
          generated_at?: string
          items?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "my_game_plans_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      network_attributions: {
        Row: {
          created_at: string
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          org_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "network_attributions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "network_orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      network_orgs: {
        Row: {
          apply_url: string | null
          code: string | null
          contact_name: string | null
          contact_role: string | null
          contact_user: string
          created_at: string
          employee_count: number | null
          id: string
          kind: string
          name: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          terms_version: string
        }
        ComputedFields: never
        Insert: {
          apply_url?: string | null
          code?: string | null
          contact_name?: string | null
          contact_role?: string | null
          contact_user: string
          created_at?: string
          employee_count?: number | null
          id?: string
          kind: string
          name: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          terms_version: string
        }
        Update: {
          apply_url?: string | null
          code?: string | null
          contact_name?: string | null
          contact_role?: string | null
          contact_user?: string
          created_at?: string
          employee_count?: number | null
          id?: string
          kind?: string
          name?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          terms_version?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          dealership_id: string
          dedupe_key: string
          entity: string | null
          entity_id: string | null
          event_at: string
          id: string
          kind: string
          link_path: string | null
          priority: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          dealership_id: string
          dedupe_key: string
          entity?: string | null
          entity_id?: string | null
          event_at?: string
          id?: string
          kind: string
          link_path?: string | null
          priority?: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dealership_id?: string
          dedupe_key?: string
          entity?: string | null
          entity_id?: string | null
          event_at?: string
          id?: string
          kind?: string
          link_path?: string | null
          priority?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_bridge_keys: {
        Row: {
          dealership_id: string
          id: string
          key_id: string
          label: string
          last_used_at: string | null
          public_key: string
          registered_at: string
          registered_by: string
          revoked_at: string | null
          revoked_by: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          id?: string
          key_id: string
          label?: string
          last_used_at?: string | null
          public_key: string
          registered_at?: string
          registered_by: string
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Update: {
          dealership_id?: string
          id?: string
          key_id?: string
          label?: string
          last_used_at?: string | null
          public_key?: string
          registered_at?: string
          registered_by?: string
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "photo_bridge_keys_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_bridge_nonces: {
        Row: {
          key_id: string
          nonce: string
          seen_at: string
        }
        ComputedFields: never
        Insert: {
          key_id: string
          nonce: string
          seen_at?: string
        }
        Update: {
          key_id?: string
          nonce?: string
          seen_at?: string
        }
        Relationships: []
      }
      photo_transfer_authorizations: {
        Row: {
          active: boolean
          byte_budget: number
          dealership_id: string
          expires_at: string
          id: string
          isolated_test_passed: boolean
          requests_per_second: number
          rights_reference: string
          verified_at: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          byte_budget: number
          dealership_id: string
          expires_at: string
          id?: string
          isolated_test_passed?: boolean
          requests_per_second: number
          rights_reference: string
          verified_at?: string
          verified_by: string
        }
        Update: {
          active?: boolean
          byte_budget?: number
          dealership_id?: string
          expires_at?: string
          id?: string
          isolated_test_passed?: boolean
          requests_per_second?: number
          rights_reference?: string
          verified_at?: string
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "photo_transfer_authorizations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_transfer_events: {
        Row: {
          actor_id: string
          created_at: string
          dealership_id: string
          event: string
          id: string
          job_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          dealership_id: string
          event: string
          id?: string
          job_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          dealership_id?: string
          event?: string
          id?: string
          job_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "photo_transfer_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "photo_transfer_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_transfer_items: {
        Row: {
          attempts: number
          byte_count: number | null
          committed_at: string | null
          content_hash: string | null
          dealership_id: string
          error_code: string | null
          height: number | null
          id: string
          job_id: string
          lease_token: string | null
          lease_until: string | null
          ordinal: number
          photo_id: string | null
          retry_at: string | null
          sanitizer: string | null
          source_hash: string
          state: string
          storage_path: string | null
          vehicle_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          byte_count?: number | null
          committed_at?: string | null
          content_hash?: string | null
          dealership_id: string
          error_code?: string | null
          height?: number | null
          id?: string
          job_id: string
          lease_token?: string | null
          lease_until?: string | null
          ordinal: number
          photo_id?: string | null
          retry_at?: string | null
          sanitizer?: string | null
          source_hash: string
          state?: string
          storage_path?: string | null
          vehicle_id: string
          width?: number | null
        }
        Update: {
          attempts?: number
          byte_count?: number | null
          committed_at?: string | null
          content_hash?: string | null
          dealership_id?: string
          error_code?: string | null
          height?: number | null
          id?: string
          job_id?: string
          lease_token?: string | null
          lease_until?: string | null
          ordinal?: number
          photo_id?: string | null
          retry_at?: string | null
          sanitizer?: string | null
          source_hash?: string
          state?: string
          storage_path?: string | null
          vehicle_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "photo_transfer_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "photo_transfer_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_transfer_items_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "vehicle_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_transfer_items_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_transfer_jobs: {
        Row: {
          authorization_id: string
          created_at: string
          csv_hash: string
          daily_source_id: string | null
          dealership_id: string
          id: string
          manifest_hash: string
          owner_id: string
          phase: string
          reviewed_at: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          authorization_id: string
          created_at?: string
          csv_hash: string
          daily_source_id?: string | null
          dealership_id: string
          id?: string
          manifest_hash: string
          owner_id: string
          phase: string
          reviewed_at?: string | null
          state?: string
        }
        Update: {
          authorization_id?: string
          created_at?: string
          csv_hash?: string
          daily_source_id?: string | null
          dealership_id?: string
          id?: string
          manifest_hash?: string
          owner_id?: string
          phase?: string
          reviewed_at?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "photo_transfer_jobs_authorization_id_fkey"
            columns: ["authorization_id"]
            isOneToOne: false
            referencedRelation: "photo_transfer_authorizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_transfer_jobs_daily_source_id_fkey"
            columns: ["daily_source_id"]
            isOneToOne: false
            referencedRelation: "feed_daily_policies"
            referencedColumns: ["source_id"]
          },
          {
            foreignKeyName: "photo_transfer_jobs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admin_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          detail: NonNullable<Json>
          id: string
          target_email: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      platform_admin_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          created_by: string
          email: string
          expires_at: string
          id: string
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by: string
          email: string
          expires_at: string
          id?: string
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string
          email?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: []
      }
      platform_owners: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      print_connections: {
        Row: {
          allowed_origin: string
          dealership_id: string
          external_dealer_id: string
          general_url: string | null
          general_verified_at: string | null
          path_pattern: string
          provenance: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          allowed_origin: string
          dealership_id: string
          external_dealer_id: string
          general_url?: string | null
          general_verified_at?: string | null
          path_pattern: string
          provenance: string
          updated_at?: string
          updated_by?: string
        }
        Update: {
          allowed_origin?: string
          dealership_id?: string
          external_dealer_id?: string
          general_url?: string | null
          general_verified_at?: string | null
          path_pattern?: string
          provenance?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "print_connections_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      print_jobs: {
        Row: {
          action: string
          content_mode: string
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          mode: string
          reprint_of: string | null
          snapshot: NonNullable<Json>
          template_version_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          content_mode?: string
          created_at?: string
          created_by?: string
          dealership_id: string
          id?: string
          mode: string
          reprint_of?: string | null
          snapshot: NonNullable<Json>
          template_version_id: string
        }
        Update: {
          action?: string
          content_mode?: string
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          mode?: string
          reprint_of?: string | null
          snapshot?: NonNullable<Json>
          template_version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "print_jobs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "print_jobs_reprint_of_fkey"
            columns: ["reprint_of"]
            isOneToOne: false
            referencedRelation: "print_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "print_jobs_template_version_id_fkey"
            columns: ["template_version_id"]
            isOneToOne: false
            referencedRelation: "print_template_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      print_template_versions: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          name: string
          state: string
          template_key: string
          version: number
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          created_by?: string
          dealership_id: string
          id?: string
          name: string
          state: string
          template_key?: string
          version: number
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          name?: string
          state?: string
          template_key?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "print_template_versions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          title: string | null
          ui_prefs: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          title?: string | null
          ui_prefs?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          title?: string | null
          ui_prefs?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      provisioning_nonces: {
        Row: {
          expires_at: string
          nonce: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          nonce: string
        }
        Update: {
          expires_at?: string
          nonce?: string
        }
        Relationships: []
      }
      public_ai_usage: {
        Row: {
          bucket: string
          calls: number
          dealership_id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          calls?: number
          dealership_id: string
          kind: string
        }
        Update: {
          bucket?: string
          calls?: number
          dealership_id?: string
          kind?: string
        }
        Relationships: []
      }
      qr_scans: {
        Row: {
          consultant_ref: string | null
          dealership_id: string
          id: string
          outcome: string
          scanned_at: string
          source: string | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          consultant_ref?: string | null
          dealership_id: string
          id?: string
          outcome: string
          scanned_at?: string
          source?: string | null
          vehicle_id: string
        }
        Update: {
          consultant_ref?: string | null
          dealership_id?: string
          id?: string
          outcome?: string
          scanned_at?: string
          source?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_scans_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_scans_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      registration_provisioning: {
        Row: {
          candidate_ids: string[]
          created_at: string
          dealership_id: string | null
          id: string
          invitation_id: string | null
          owner_email: string
          request: NonNullable<Json>
          resolved_at: string | null
          resolved_by: string | null
          review_reason: string | null
          source_agreement_id: string
          source_system: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          candidate_ids?: string[]
          created_at?: string
          dealership_id?: string | null
          id?: string
          invitation_id?: string | null
          owner_email: string
          request?: NonNullable<Json>
          resolved_at?: string | null
          resolved_by?: string | null
          review_reason?: string | null
          source_agreement_id: string
          source_system: string
          status: string
          updated_at?: string
        }
        Update: {
          candidate_ids?: string[]
          created_at?: string
          dealership_id?: string | null
          id?: string
          invitation_id?: string | null
          owner_email?: string
          request?: NonNullable<Json>
          resolved_at?: string | null
          resolved_by?: string | null
          review_reason?: string | null
          source_agreement_id?: string
          source_system?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_provisioning_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registration_provisioning_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "invitations"
            referencedColumns: ["id"]
          },
        ]
      }
      renquest_access_requests: {
        Row: {
          action: string
          actor: NonNullable<Json>
          created_at: string
          email: string
          idempotency_key: string
          request_id: string
          result: NonNullable<Json>
          role: string
          tenant: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: NonNullable<Json>
          created_at?: string
          email: string
          idempotency_key: string
          request_id: string
          result: NonNullable<Json>
          role: string
          tenant: string
        }
        Update: {
          action?: string
          actor?: NonNullable<Json>
          created_at?: string
          email?: string
          idempotency_key?: string
          request_id?: string
          result?: NonNullable<Json>
          role?: string
          tenant?: string
        }
        Relationships: []
      }
      renquest_connector_events: {
        Row: {
          created_at: string
          detail: NonNullable<Json>
          id: string
          kind: string
          ok: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          kind: string
          ok: boolean
        }
        Update: {
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          kind?: string
          ok?: boolean
        }
        Relationships: []
      }
      renquest_connector_state: {
        Row: {
          handshake_at: string | null
          id: boolean
          key_id: string | null
          last_grant_at: string | null
        }
        ComputedFields: never
        Insert: {
          handshake_at?: string | null
          id?: boolean
          key_id?: string | null
          last_grant_at?: string | null
        }
        Update: {
          handshake_at?: string | null
          id?: boolean
          key_id?: string | null
          last_grant_at?: string | null
        }
        Relationships: []
      }
      renquest_nonces: {
        Row: {
          expires_at: string
          nonce: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          nonce: string
        }
        Update: {
          expires_at?: string
          nonce?: string
        }
        Relationships: []
      }
      sales_goals: {
        Row: {
          dealership_id: string
          id: string
          month: number
          units: number
          updated_at: string
          updated_by: string
          user_id: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          id?: string
          month: number
          units: number
          updated_at?: string
          updated_by: string
          user_id?: string | null
          year: number
        }
        Update: {
          dealership_id?: string
          id?: string
          month?: number
          units?: number
          updated_at?: string
          updated_by?: string
          user_id?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_goals_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_tasks: {
        Row: {
          assigned_to: string
          completed_at: string | null
          created_at: string
          created_by: string
          customer_id: string | null
          deal_id: string | null
          dealership_id: string
          due_at: string
          id: string
          kind: string
          source: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assigned_to: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string | null
          deal_id?: string | null
          dealership_id: string
          due_at: string
          id?: string
          kind?: string
          source?: string
          status?: string
          title: string
        }
        Update: {
          assigned_to?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string | null
          deal_id?: string | null
          dealership_id?: string
          due_at?: string
          id?: string
          kind?: string
          source?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_tasks_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_tasks_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_tasks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      shopper_garage_vehicles: {
        Row: {
          dealership_id: string
          id: string
          notes: string
          notes_updated_at: string | null
          saved_at: string
          stock_number: string | null
          title: string
          user_id: string
          vehicle_id: string | null
          vehicle_token: string
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          id?: string
          notes?: string
          notes_updated_at?: string | null
          saved_at?: string
          stock_number?: string | null
          title: string
          user_id: string
          vehicle_id?: string | null
          vehicle_token: string
        }
        Update: {
          dealership_id?: string
          id?: string
          notes?: string
          notes_updated_at?: string | null
          saved_at?: string
          stock_number?: string | null
          title?: string
          user_id?: string
          vehicle_id?: string | null
          vehicle_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopper_garage_vehicles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopper_garage_vehicles_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      signage_destinations: {
        Row: {
          approved: boolean
          approved_by: string | null
          card_id: string | null
          dealership_id: string
          id: string
          internal_dave: boolean
          kind: string
          name: string
          provenance: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          approved_by?: string | null
          card_id?: string | null
          dealership_id: string
          id?: string
          internal_dave?: boolean
          kind?: string
          name: string
          provenance?: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          approved?: boolean
          approved_by?: string | null
          card_id?: string | null
          dealership_id?: string
          id?: string
          internal_dave?: boolean
          kind?: string
          name?: string
          provenance?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signage_destinations_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "business_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signage_destinations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      signage_jobs: {
        Row: {
          action: string
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          mode: string
          sign_id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          created_by?: string
          dealership_id: string
          id?: string
          mode: string
          sign_id: string
          snapshot: NonNullable<Json>
        }
        Update: {
          action?: string
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          mode?: string
          sign_id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "signage_jobs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signage_jobs_sign_id_fkey"
            columns: ["sign_id"]
            isOneToOne: false
            referencedRelation: "signage_signs"
            referencedColumns: ["id"]
          },
        ]
      }
      signage_scans: {
        Row: {
          assigned_to: string | null
          campaign: string
          dealership_id: string
          id: string
          placement: string
          scanned_at: string
          sign_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          campaign: string
          dealership_id: string
          id?: string
          placement: string
          scanned_at?: string
          sign_id: string
        }
        Update: {
          assigned_to?: string | null
          campaign?: string
          dealership_id?: string
          id?: string
          placement?: string
          scanned_at?: string
          sign_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signage_scans_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signage_scans_sign_id_fkey"
            columns: ["sign_id"]
            isOneToOne: false
            referencedRelation: "signage_signs"
            referencedColumns: ["id"]
          },
        ]
      }
      signage_settings: {
        Row: {
          dealership_id: string
          origin_confirmed: boolean
          stable_origin: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          origin_confirmed?: boolean
          stable_origin?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dealership_id?: string
          origin_confirmed?: boolean
          stable_origin?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signage_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      signage_signs: {
        Row: {
          active: boolean
          assigned_to: string | null
          campaign: string
          config: NonNullable<Json>
          created_at: string
          created_by: string
          dealership_id: string
          destination_id: string | null
          id: string
          journey: string
          name: string
          placement: string
          token: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          assigned_to?: string | null
          campaign?: string
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          dealership_id: string
          destination_id?: string | null
          id?: string
          journey?: string
          name: string
          placement?: string
          token?: string
          updated_at?: string
          version?: number
        }
        Update: {
          active?: boolean
          assigned_to?: string | null
          campaign?: string
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          dealership_id?: string
          destination_id?: string | null
          id?: string
          journey?: string
          name?: string
          placement?: string
          token?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "signage_signs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signage_signs_destination_id_fkey"
            columns: ["destination_id"]
            isOneToOne: false
            referencedRelation: "signage_destinations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          request_id: string
          sender_id: string
          seq: number
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          request_id: string
          sender_id: string
          seq?: never
          thread_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          request_id?: string
          sender_id?: string
          seq?: never
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "staff_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_recovery_email_requests: {
        Row: {
          created_at: string
          dealership_id: string
          recovery_email: string
          set_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dealership_id: string
          recovery_email: string
          set_by: string
          user_id: string
        }
        Update: {
          created_at?: string
          dealership_id?: string
          recovery_email?: string
          set_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_recovery_email_requests_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_recovery_email_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_recovery_emails: {
        Row: {
          recovery_email: string
          set_by: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          recovery_email: string
          set_by?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          recovery_email?: string
          set_by?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      staff_thread_members: {
        Row: {
          last_read_seq: number
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_seq?: number
          thread_id: string
          user_id: string
        }
        Update: {
          last_read_seq?: number
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_thread_members_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "staff_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_threads: {
        Row: {
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          kind: string
          location: string | null
          note: string
          request_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          dealership_id: string
          id?: string
          kind: string
          location?: string | null
          note?: string
          request_id: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          kind?: string
          location?: string | null
          note?: string
          request_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_threads_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      sticker_output_events: {
        Row: {
          actor_id: string
          created_at: string
          dealership_id: string
          id: string
          job_id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          dealership_id: string
          id?: string
          job_id: string
          kind: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          dealership_id?: string
          id?: string
          job_id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "sticker_output_events_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sticker_output_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "print_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      stip_links: {
        Row: {
          channel: string
          completed_at: string | null
          created_at: string
          created_by: string
          customer_id: string
          deal_id: string
          dealership_id: string
          delivery_status: string
          expires_at: string
          id: string
          last_viewed_at: string | null
          revoked_at: string | null
          token_hash: string
          uploads: number
        }
        ComputedFields: never
        Insert: {
          channel: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          customer_id: string
          deal_id: string
          dealership_id: string
          delivery_status: string
          expires_at: string
          id?: string
          last_viewed_at?: string | null
          revoked_at?: string | null
          token_hash: string
          uploads?: number
        }
        Update: {
          channel?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string
          deal_id?: string
          dealership_id?: string
          delivery_status?: string
          expires_at?: string
          id?: string
          last_viewed_at?: string | null
          revoked_at?: string | null
          token_hash?: string
          uploads?: number
        }
        Relationships: [
          {
            foreignKeyName: "stip_links_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stip_links_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stip_links_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      stip_settings: {
        Row: {
          dealership_id: string
          enabled_kinds: string[]
          link_ttl_hours: number
          reminder_hours: number[]
          retention_days: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dealership_id: string
          enabled_kinds?: string[]
          link_ttl_hours?: number
          reminder_hours?: number[]
          retention_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dealership_id?: string
          enabled_kinds?: string[]
          link_ttl_hours?: number
          reminder_hours?: number[]
          retention_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stip_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      stip_verifications: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          authorization_ref: string
          created_at: string
          created_by: string
          deal_id: string
          dealership_id: string
          id: string
          purpose: string
          recipient_name: string
          recipient_verified: boolean
          status: string
          target: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          authorization_ref: string
          created_at?: string
          created_by: string
          deal_id: string
          dealership_id: string
          id?: string
          purpose: string
          recipient_name: string
          recipient_verified?: boolean
          status?: string
          target: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          authorization_ref?: string
          created_at?: string
          created_by?: string
          deal_id?: string
          dealership_id?: string
          id?: string
          purpose?: string
          recipient_name?: string
          recipient_verified?: boolean
          status?: string
          target?: string
        }
        Relationships: [
          {
            foreignKeyName: "stip_verifications_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stip_verifications_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      support_alerts: {
        Row: {
          audience: string
          body: string
          created_at: string
          dealership_id: string
          id: string
          kind: string
          priority: string
          read_at: string | null
          ticket_id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          body?: string
          created_at?: string
          dealership_id: string
          id?: string
          kind: string
          priority: string
          read_at?: string | null
          ticket_id: string
          title: string
          user_id: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          dealership_id?: string
          id?: string
          kind?: string
          priority?: string
          read_at?: string | null
          ticket_id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_alerts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_alerts_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_messages: {
        Row: {
          author_id: string
          body: string
          created_at: string
          from_staff: boolean
          id: string
          kind: string
          request_id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          from_staff: boolean
          id?: string
          kind?: string
          request_id: string
          ticket_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          from_staff?: boolean
          id?: string
          kind?: string
          request_id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          category: string
          created_at: string
          dealership_id: string
          description: string
          id: string
          last_activity_at: string
          priority: string
          reporter_id: string
          request_id: string
          resolved_at: string | null
          status: string
          subject: string
          ticket_number: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          dealership_id: string
          description: string
          id?: string
          last_activity_at?: string
          priority: string
          reporter_id: string
          request_id: string
          resolved_at?: string | null
          status?: string
          subject: string
          ticket_number?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          dealership_id?: string
          description?: string
          id?: string
          last_activity_at?: string
          priority?: string
          reporter_id?: string
          request_id?: string
          resolved_at?: string | null
          status?: string
          subject?: string
          ticket_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      team_roster_entries: {
        Row: {
          created_at: string
          created_by: string
          dealership_id: string
          email: string | null
          full_name: string
          id: string
          import_batch: string
          invitation_id: string | null
          phone: string | null
          role: Database["public"]["Enums"]["dealership_role"]
          source_file: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          dealership_id: string
          email?: string | null
          full_name: string
          id?: string
          import_batch: string
          invitation_id?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["dealership_role"]
          source_file?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          dealership_id?: string
          email?: string | null
          full_name?: string
          id?: string
          import_batch?: string
          invitation_id?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["dealership_role"]
          source_file?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_roster_entries_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_roster_entries_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "invitations"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_in_submissions: {
        Row: {
          assigned_to: string | null
          captured_by: string | null
          condition_notes: Json | null
          consent_text: string
          consented_at: string
          consumer_user_id: string
          contact: NonNullable<Json>
          created_at: string
          dealership_id: string
          disclosures: NonNullable<Json>
          id: string
          photo_paths: string[]
          shots: NonNullable<Json>
          source: string
          staff_note: string | null
          status: string
          updated_at: string
          vehicle: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          captured_by?: string | null
          condition_notes?: Json | null
          consent_text: string
          consented_at?: string
          consumer_user_id: string
          contact?: NonNullable<Json>
          created_at?: string
          dealership_id: string
          disclosures?: NonNullable<Json>
          id?: string
          photo_paths?: string[]
          shots?: NonNullable<Json>
          source?: string
          staff_note?: string | null
          status?: string
          updated_at?: string
          vehicle?: NonNullable<Json>
        }
        Update: {
          assigned_to?: string | null
          captured_by?: string | null
          condition_notes?: Json | null
          consent_text?: string
          consented_at?: string
          consumer_user_id?: string
          contact?: NonNullable<Json>
          created_at?: string
          dealership_id?: string
          disclosures?: NonNullable<Json>
          id?: string
          photo_paths?: string[]
          shots?: NonNullable<Json>
          source?: string
          staff_note?: string | null
          status?: string
          updated_at?: string
          vehicle?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "trade_in_submissions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicle_addendum_items: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          dealership_id: string
          description: string
          id: string
          position: number
          price: number | null
          source: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          created_by?: string | null
          dealership_id: string
          description: string
          id?: string
          position?: number
          price?: number | null
          source?: string
          vehicle_id: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          dealership_id?: string
          description?: string
          id?: string
          position?: number
          price?: number | null
          source?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_addendum_items_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_addendum_items_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_carfax_reports: {
        Row: {
          created_at: string
          dealership_id: string
          file_size: number
          id: string
          mime_type: string
          original_file_name: string
          storage_path: string
          uploaded_by: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dealership_id: string
          file_size: number
          id?: string
          mime_type?: string
          original_file_name: string
          storage_path: string
          uploaded_by: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          dealership_id?: string
          file_size?: number
          id?: string
          mime_type?: string
          original_file_name?: string
          storage_path?: string
          uploaded_by?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_carfax_reports_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_carfax_reports_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_chats: {
        Row: {
          consumer_user_id: string | null
          contact_email: string | null
          conversation_id: string | null
          created_at: string
          customer_id: string | null
          dealer_name: string
          dealership_id: string
          expires_at: string
          id: string
          language: string
          live_sessions: number
          secret_hash: string
          transcript: NonNullable<Json>
          turns: number
          vehicle_id: string
          vehicle_title: string
          voice_tts_count: number
        }
        ComputedFields: never
        Insert: {
          consumer_user_id?: string | null
          contact_email?: string | null
          conversation_id?: string | null
          created_at?: string
          customer_id?: string | null
          dealer_name?: string
          dealership_id: string
          expires_at?: string
          id?: string
          language?: string
          live_sessions?: number
          secret_hash: string
          transcript?: NonNullable<Json>
          turns?: number
          vehicle_id: string
          vehicle_title?: string
          voice_tts_count?: number
        }
        Update: {
          consumer_user_id?: string | null
          contact_email?: string | null
          conversation_id?: string | null
          created_at?: string
          customer_id?: string | null
          dealer_name?: string
          dealership_id?: string
          expires_at?: string
          id?: string
          language?: string
          live_sessions?: number
          secret_hash?: string
          transcript?: NonNullable<Json>
          turns?: number
          vehicle_id?: string
          vehicle_title?: string
          voice_tts_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_chats_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_chats_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_destinations: {
        Row: {
          created_at: string
          dealership_id: string
          destination_url: string
          external_dealer_id: string
          external_vehicle_id: string
          original_url: string
          provenance: string
          status: string
          vehicle_id: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dealership_id: string
          destination_url: string
          external_dealer_id: string
          external_vehicle_id: string
          original_url: string
          provenance: string
          status?: string
          vehicle_id: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          created_at?: string
          dealership_id?: string
          destination_url?: string
          external_dealer_id?: string
          external_vehicle_id?: string
          original_url?: string
          provenance?: string
          status?: string
          vehicle_id?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_destinations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_destinations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_photos: {
        Row: {
          approved: boolean
          caption: string | null
          created_at: string
          dealership_id: string
          id: string
          position: number
          storage_path: string
          uploaded_by: string | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          caption?: string | null
          created_at?: string
          dealership_id: string
          id?: string
          position?: number
          storage_path: string
          uploaded_by?: string | null
          vehicle_id: string
        }
        Update: {
          approved?: boolean
          caption?: string | null
          created_at?: string
          dealership_id?: string
          id?: string
          position?: number
          storage_path?: string
          uploaded_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_photos_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_photos_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_spec_sheets: {
        Row: {
          fetched_at: string
          source: string
          specs: NonNullable<Json>
          vehicle_id: string
          vin: string
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          source: string
          specs: NonNullable<Json>
          vehicle_id: string
          vin: string
        }
        Update: {
          fetched_at?: string
          source?: string
          specs?: NonNullable<Json>
          vehicle_id?: string
          vin?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_spec_sheets_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          body_style: string | null
          condition: string
          created_at: string
          created_by: string | null
          dealership_id: string
          description: string | null
          drivetrain: string | null
          engine: string | null
          exterior_color: string | null
          fuel_type: string | null
          id: string
          interior_color: string | null
          inventory_received_at: string | null
          last_import_id: string | null
          last_seen_at: string | null
          listed_options: NonNullable<Json>
          location_id: string | null
          make: string | null
          manual_overrides: string[]
          mileage: number | null
          missing_since: string | null
          model: string | null
          msrp: number | null
          price: number | null
          public_token: string
          public_visible: boolean
          source: string
          source_key: string | null
          source_photo_urls: string[]
          source_updated_at: string | null
          specs_verified: boolean
          status: string
          sticker_arrival_at: string | null
          stock_number: string | null
          transmission: string | null
          trim_level: string | null
          updated_at: string
          vin: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          body_style?: string | null
          condition?: string
          created_at?: string
          created_by?: string | null
          dealership_id: string
          description?: string | null
          drivetrain?: string | null
          engine?: string | null
          exterior_color?: string | null
          fuel_type?: string | null
          id?: string
          interior_color?: string | null
          inventory_received_at?: string | null
          last_import_id?: string | null
          last_seen_at?: string | null
          listed_options?: NonNullable<Json>
          location_id?: string | null
          make?: string | null
          manual_overrides?: string[]
          mileage?: number | null
          missing_since?: string | null
          model?: string | null
          msrp?: number | null
          price?: number | null
          public_token?: string
          public_visible?: boolean
          source?: string
          source_key?: string | null
          source_photo_urls?: string[]
          source_updated_at?: string | null
          specs_verified?: boolean
          status?: string
          sticker_arrival_at?: string | null
          stock_number?: string | null
          transmission?: string | null
          trim_level?: string | null
          updated_at?: string
          vin?: string | null
          year?: number | null
        }
        Update: {
          body_style?: string | null
          condition?: string
          created_at?: string
          created_by?: string | null
          dealership_id?: string
          description?: string | null
          drivetrain?: string | null
          engine?: string | null
          exterior_color?: string | null
          fuel_type?: string | null
          id?: string
          interior_color?: string | null
          inventory_received_at?: string | null
          last_import_id?: string | null
          last_seen_at?: string | null
          listed_options?: NonNullable<Json>
          location_id?: string | null
          make?: string | null
          manual_overrides?: string[]
          mileage?: number | null
          missing_since?: string | null
          model?: string | null
          msrp?: number | null
          price?: number | null
          public_token?: string
          public_visible?: boolean
          source?: string
          source_key?: string | null
          source_photo_urls?: string[]
          source_updated_at?: string | null
          specs_verified?: boolean
          status?: string
          sticker_arrival_at?: string | null
          stock_number?: string | null
          transmission?: string | null
          trim_level?: string | null
          updated_at?: string
          vin?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: { Args: { _token: string }; Returns: string }
      alert_managers: { Args: { _d: string }; Returns: string[] }
      alert_route: {
        Args: { _assigned: string; _d: string }
        Returns: string[]
      }
      alert_send: {
        Args: {
          _body: string
          _d: string
          _dedupe: string
          _entity: string
          _entity_id: string
          _kind: string
          _link: string
          _priority: string
          _title: string
          _users: string[]
        }
        Returns: number
      }
      alerts_mark_read: {
        Args: { _d: string; _ids: string[] }
        Returns: number
      }
      alerts_sweep: { Args: { _d: string }; Returns: number }
      approve_feed_source: { Args: { _source_id: string }; Returns: undefined }
      auth_user_id_for_unconfirmed_email: {
        Args: { _email: string }
        Returns: string
      }
      business_card_shopper_access: {
        Args: { _token: string }
        Returns: boolean
      }
      business_card_shopper_start: {
        Args: {
          _consent: boolean
          _name: string
          _phone: string
          _token: string
        }
        Returns: Json
      }
      business_card_shopper_status: { Args: { _token: string }; Returns: Json }
      can_edit_inventory: {
        Args: { _dealership_id: string; _user_id: string }
        Returns: boolean
      }
      claim_direct_onboarding: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      claim_handoff: { Args: { _conversation_id: string }; Returns: undefined }
      commit_feed_import: {
        Args: {
          _errors: Json
          _file_name: string
          _file_sha256: string
          _rows: Json
          _source_id: string
          _total_rows: number
        }
        Returns: string
      }
      commit_hiline_daily: {
        Args: { p_receipt: string; p_rows: Json; p_source: string }
        Returns: Json
      }
      commit_inventory_import: {
        Args: {
          _dealership_id: string
          _errors: Json
          _file_name: string
          _file_sha256: string
          _location_id: string
          _mapping: Json
          _mode: string
          _rows: Json
          _total_rows: number
        }
        Returns: string
      }
      commit_inventory_import_partial: {
        Args: {
          _dealership_id: string
          _errors: Json
          _file_name: string
          _file_sha256: string
          _location_id: string
          _mapping: Json
          _rows: Json
          _skipped_rows: number
          _total_rows: number
        }
        Returns: string
      }
      confirm_my_recovery_email: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      create_dealership: {
        Args: {
          _address: string
          _city: string
          _dealer_type?: string
          _email: string
          _location_name: string
          _name: string
          _phone: string
          _postal: string
          _state: string
          _timezone: string
          _website: string
        }
        Returns: string
      }
      create_print_job: {
        Args: {
          _action: string
          _dealership_id: string
          _layout: Json
          _mode: string
          _original?: boolean
          _reprint?: string
          _template_id: string
          _vehicle_ids: string[]
        }
        Returns: string
      }
      dave_budget_admit: {
        Args: { _dealership: string; _est: number; _kind: string }
        Returns: string
      }
      dave_qr_bound_access: { Args: { _secret: string }; Returns: boolean }
      dave_qr_context: { Args: { _sign_token: string }; Returns: Json }
      dave_qr_context_core: { Args: { _sign_token: string }; Returns: Json }
      dave_qr_hiline_contact: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dave_qr_hiline_finish_turn: {
        Args: {
          _reply: string
          _request: string
          _response: Json
          _secret: string
        }
        Returns: Json
      }
      dave_qr_hiline_followup: {
        Args: { _input?: Json; _secret: string }
        Returns: Json
      }
      dave_qr_hiline_is_linked: { Args: { _secret: string }; Returns: boolean }
      dave_qr_hiline_resume: { Args: Record<PropertyKey, never>; Returns: Json }
      dave_qr_hiline_start: {
        Args: { _contact: Json; _vehicle_token: string }
        Returns: Json
      }
      dave_qr_inventory: {
        Args: { _criteria?: Json; _page?: number; _secret: string }
        Returns: Json
      }
      dave_qr_inventory_legacy: {
        Args: { _criteria?: Json; _page?: number; _secret: string }
        Returns: Json
      }
      dave_qr_live_website: { Args: { _id: string }; Returns: boolean }
      dave_qr_photo_path: {
        Args: { _photo: string; _secret: string }
        Returns: string
      }
      dave_qr_photo_path_legacy: {
        Args: { _photo: string; _secret: string }
        Returns: string
      }
      dave_qr_resume_verified: { Args: { _sign_token: string }; Returns: Json }
      dave_qr_start: { Args: { _sign_token: string }; Returns: Json }
      dave_qr_start_verified: {
        Args: { _entry: string; _sign_token: string; _vehicle_token?: string }
        Returns: Json
      }
      dave_qr_submit: { Args: { _input: Json; _secret: string }; Returns: Json }
      dave_qr_submit_legacy: {
        Args: { _input: Json; _secret: string }
        Returns: Json
      }
      dave_qr_turn: {
        Args: {
          _criteria?: Json
          _message: string
          _request: string
          _secret: string
        }
        Returns: Json
      }
      dave_qr_turn_legacy: {
        Args: {
          _criteria?: Json
          _message: string
          _request: string
          _secret: string
        }
        Returns: Json
      }
      dave_qr_verified_access: { Args: { _secret: string }; Returns: boolean }
      dave_qr_verified_user: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      deal_paperwork_create: {
        Args: {
          _deal: string
          _kind: string
          _sandbox: boolean
          _title: string
        }
        Returns: string
      }
      deal_paperwork_transition: {
        Args: { _action: string; _doc: string; _mode?: string }
        Returns: string
      }
      dealership_is_active: {
        Args: { _dealership_id: string }
        Returns: boolean
      }
      dealership_package: { Args: { _dealership_id: string }; Returns: string }
      dealership_role_group: {
        Args: { _group: string }
        Returns: Database["public"]["Enums"]["dealership_role"][]
      }
      diq_sales_add_person: {
        Args: { _card?: string; _email: string; _name?: string }
        Returns: Json
      }
      diq_sales_approve: {
        Args: { _role: string; _user_id: string }
        Returns: Json
      }
      diq_sales_approve_email: {
        Args: { _actor: string; _email: string; _role: string }
        Returns: Json
      }
      diq_sales_approve_request: {
        Args: { _id: string; _role: string }
        Returns: Json
      }
      diq_sales_assignment_eligible: {
        Args: { _uid: string }
        Returns: boolean
      }
      diq_sales_campaign_approve: { Args: { _campaign: string }; Returns: Json }
      diq_sales_campaign_build_audience: {
        Args: { _campaign: string }
        Returns: Json
      }
      diq_sales_campaign_can_access: {
        Args: { _campaign: string; _uid: string }
        Returns: boolean
      }
      diq_sales_campaign_dispatch_sim: {
        Args: { _campaign: string; _step: number }
        Returns: Json
      }
      diq_sales_campaign_log_live_block: {
        Args: { _campaign: string; _reasons: string[] }
        Returns: undefined
      }
      diq_sales_campaign_record_outcome: {
        Args: { _kind: string; _message: string; _note: string }
        Returns: undefined
      }
      diq_sales_campaign_return: {
        Args: { _campaign: string; _note: string }
        Returns: undefined
      }
      diq_sales_campaign_stop: {
        Args: { _campaign: string }
        Returns: undefined
      }
      diq_sales_campaign_submit: {
        Args: { _campaign: string }
        Returns: undefined
      }
      diq_sales_can_access: {
        Args: { _prospect: string; _uid: string }
        Returns: boolean
      }
      diq_sales_card_admin: { Args: { _uid: string }; Returns: boolean }
      diq_sales_card_assign: {
        Args: { _card: string; _reason?: string; _rep: string }
        Returns: undefined
      }
      diq_sales_card_chat_tick: {
        Args: { _token: string; _visitor: string }
        Returns: boolean
      }
      diq_sales_card_lead: {
        Args: {
          _consent: boolean
          _email: string
          _message: string
          _name: string
          _phone: string
          _store: string
          _token: string
          _visitor: string
        }
        Returns: boolean
      }
      diq_sales_card_owner_live: {
        Args: { _linked: string; _mgr: string }
        Returns: boolean
      }
      diq_sales_card_rep_eligible: { Args: { _uid: string }; Returns: boolean }
      diq_sales_card_reps: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          role: string
          user_id: string
        }[]
      }
      diq_sales_card_roster: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          has_card: boolean
          role: string
          staff_active: boolean
          user_id: string
        }[]
      }
      diq_sales_claim_preapproval: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      diq_sales_company_key: { Args: { _name: string }; Returns: string }
      diq_sales_confirmed_user: { Args: { _email: string }; Returns: string }
      diq_sales_contact_holds: {
        Args: {
          _c: Omit<
            Database["public"]["Tables"]["diq_sales_partner_contacts"]["Row"],
            Database["public"]["Tables"]["diq_sales_partner_contacts"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      diq_sales_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          email: string
          role: string
          user_id: string
        }[]
      }
      diq_sales_find_users: {
        Args: { _offset?: number; _q: string }
        Returns: {
          email: string
          email_confirmed: boolean
          full_name: string
          is_platform_admin: boolean
          registered_at: string
          request_status: string
          staff_active: boolean
          staff_role: string
          user_id: string
        }[]
      }
      diq_sales_grant: {
        Args: { _email: string; _role: string }
        Returns: Json
      }
      diq_sales_is_manager: { Args: { _uid: string }; Returns: boolean }
      diq_sales_link_card: {
        Args: { _actor: string; _card: string; _rep: string }
        Returns: undefined
      }
      diq_sales_open_directory_lead: {
        Args: {
          _address_line: string
          _city: string
          _company_type?: string
          _phone: string
          _source_provider: string
          _source_reference: string
          _state: string
          _store_name: string
          _website: string
        }
        Returns: {
          already_exists: boolean
          prospect_id: string
        }[]
      }
      diq_sales_partner_can_access: {
        Args: { _partner: string; _uid: string }
        Returns: boolean
      }
      diq_sales_partner_save: {
        Args: {
          _catalog_key: string
          _category: string
          _domain: string
          _family_note: string
          _name: string
          _notes: string
          _region: string
          _size_tier: string
          _source: string
          _source_note: string
          _website: string
        }
        Returns: {
          accessible: boolean
          already_exists: boolean
          partner_id: string
        }[]
      }
      diq_sales_pending_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          account: string
          card_name: string
          card_user: string
          email: string
          full_name: string
          id: string
          note: string
          requested_at: string
          source: string
          status: string
        }[]
      }
      diq_sales_pending_upsert: {
        Args: {
          _actor: string
          _card: string
          _email: string
          _name: string
          _source: string
        }
        Returns: string
      }
      diq_sales_preapprove: {
        Args: { _actor: string; _id: string }
        Returns: Json
      }
      diq_sales_public_card: {
        Args: { _token: string }
        Returns: {
          avatar_path: string
          bio: string
          bio_es: string
          display_name: string
          email: string
          phone: string
          title: string
        }[]
      }
      diq_sales_reject_request: { Args: { _id: string }; Returns: Json }
      diq_sales_request_access: { Args: { _note?: string }; Returns: Json }
      diq_sales_revoke: {
        Args: { _confirm: string; _user_id: string }
        Returns: Json
      }
      diq_sales_role: { Args: { _uid: string }; Returns: string }
      diq_sales_self_email_confirmed: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      diq_sales_suppress: {
        Args: { _email: string; _note: string; _reason: string }
        Returns: boolean
      }
      direct_onboard_team_member: {
        Args: {
          _dealership_id: string
          _email: string
          _role: Database["public"]["Enums"]["dealership_role"]
        }
        Returns: string
      }
      ensure_member_profile_card: {
        Args: { _dealer: string; _user: string }
        Returns: undefined
      }
      find_customer_duplicate: {
        Args: { _dealership_id: string; _email: string; _phone: string }
        Returns: {
          customer_id: string
          mine: boolean
          visible: boolean
        }[]
      }
      followup_stop_customer: {
        Args: { _customer: string; _reason: string }
        Returns: undefined
      }
      game_plan_ack: { Args: { _p: string }; Returns: undefined }
      game_plan_progress: {
        Args: { _done: boolean; _reported: number; _target: string }
        Returns: undefined
      }
      game_plan_publish: { Args: { _p: string }; Returns: string }
      game_plan_read: { Args: { _d: string; _day?: string }; Returns: Json }
      game_plan_save: {
        Args: { _d: string; _day: string; _priorities: string; _targets: Json }
        Returns: string
      }
      game_plan_visible: { Args: { _p: string }; Returns: boolean }
      garage_export_authorize: {
        Args: { _challenge: string; _include_notes: boolean; _items: string[] }
        Returns: string
      }
      garage_export_redeem: {
        Args: { _code: string; _verifier: string }
        Returns: Json
      }
      garage_list: { Args: { _token: string }; Returns: Json }
      garage_note: { Args: { _id: string; _note: string }; Returns: boolean }
      garage_remove: { Args: { _id: string }; Returns: boolean }
      garage_save: { Args: { _token: string }; Returns: Json }
      garage_shopper: { Args: Record<PropertyKey, never>; Returns: string }
      handoff_queue: {
        Args: { _dealership_id: string }
        Returns: {
          ack_at: string
          channel: string
          claimed_at: string
          claimed_by: string
          conversation_id: string
          customer_first_name: string
          reason: string
          requested_at: string
          sla_due_at: string
          status: string
        }[]
      }
      has_dealership_role: {
        Args: {
          _dealership_id: string
          _roles: Database["public"]["Enums"]["dealership_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hs36_audit: {
        Args: {
          _action: string
          _actor: string
          _details?: Json
          _inv: Omit<
            Database["public"]["Tables"]["hs36_invitations"]["Row"],
            Database["public"]["Tables"]["hs36_invitations"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      hs36_cancel_invitation: { Args: { _id: string }; Returns: undefined }
      hs36_create_invitation: {
        Args: { _channel: string; _customer: string; _deal: string }
        Returns: {
          delivery_status: string
          expires_at: string
          gift_months: number
          invitation_id: string
          token: string
        }[]
      }
      hs36_invitation_view: {
        Args: { _token: string }
        Returns: {
          customer_first_name: string
          dealership_name: string
          expires_at: string
          gift_months: number
          hs36_sync_status: string
          salesperson_name: string
          share_documents: boolean
          share_photos: boolean
          share_vehicle: boolean
          share_with_dealer: boolean
          sharing_revoked_at: string
          status: string
          vehicle_title: string
        }[]
      }
      hs36_respond: {
        Args: {
          _accept: boolean
          _share_documents: boolean
          _share_photos: boolean
          _share_vehicle: boolean
          _share_with_dealer: boolean
          _terms: boolean
          _token: string
        }
        Returns: string
      }
      hs36_retention_stats: {
        Args: { _dealership: string }
        Returns: {
          accepted: number
          cancelled: number
          declined: number
          expired: number
          invited: number
          marketplace_referrals: number
          open_invites: number
          sharing_revoked: number
          sharing_with_dealer: number
          vehicle_linked: number
        }[]
      }
      hs36_track_marketplace: { Args: { _token: string }; Returns: undefined }
      hs36_update_sharing: {
        Args: {
          _share_documents: boolean
          _share_photos: boolean
          _share_vehicle: boolean
          _share_with_dealer: boolean
          _token: string
        }
        Returns: undefined
      }
      import_team_roster: {
        Args: { _dealership_id: string; _rows: Json; _source_file?: string }
        Returns: Json
      }
      invitation_preview: {
        Args: { _token: string }
        Returns: {
          accepted: boolean
          dealership_name: string
          email: string
          expired: boolean
          role: Database["public"]["Enums"]["dealership_role"]
        }[]
      }
      is_dealer_manager: { Args: { _d: string; _u: string }; Returns: boolean }
      is_dealer_owner: { Args: { _d: string; _u: string }; Returns: boolean }
      is_dealer_staff: { Args: { _d: string; _u: string }; Returns: boolean }
      is_member: {
        Args: { _dealership_id: string; _user_id: string }
        Returns: boolean
      }
      lead_can_delete: { Args: { _dealership: string }; Returns: boolean }
      lead_delete: {
        Args: { _customer: string; _dealership: string; _reason?: string }
        Returns: undefined
      }
      lead_deleted_list: {
        Args: { _dealership: string }
        Returns: {
          assigned_to: string
          delete_reason: string
          deleted_at: string
          deleted_by: string
          email: string
          first_name: string
          id: string
          last_name: string
          phone: string
          status: string
        }[]
      }
      lead_is_deleted: { Args: { _customer: string }; Returns: boolean }
      lead_restore: {
        Args: { _customer: string; _dealership: string }
        Returns: undefined
      }
      league_board: { Args: { _d: string; _week?: string }; Returns: Json }
      league_can_manage: { Args: { _d: string }; Returns: boolean }
      league_can_view: { Args: { _d: string }; Returns: boolean }
      league_confirm: {
        Args: { _id: string; _kind: string }
        Returns: undefined
      }
      league_ensure_week: {
        Args: { _d: string; _week: string }
        Returns: undefined
      }
      league_finalize_week: {
        Args: { _d: string; _week: string }
        Returns: Json
      }
      league_game_sport: {
        Args: { _d: string; _week?: string }
        Returns: string
      }
      league_pairings: {
        Args: { _roster: string[]; _round: number }
        Returns: {
          away_user: string
          home_user: string
        }[]
      }
      league_record_entry: {
        Args: {
          _d: string
          _day: string
          _kind: string
          _note?: string
          _quantity: number
          _source_ref: string
          _user: string
        }
        Returns: string
      }
      league_schedule: { Args: { _d: string; _week?: string }; Returns: Json }
      league_set_helmet: {
        Args: { _d: string; _grill: string; _shell: string }
        Returns: undefined
      }
      league_set_helmet_logo: {
        Args: { _d: string; _path: string }
        Returns: undefined
      }
      league_set_sport: {
        Args: { _d: string; _sport: string; _week?: string }
        Returns: string
      }
      league_void_entry: {
        Args: { _id: string; _reason: string }
        Returns: undefined
      }
      league_week_start: { Args: { _at?: string; _d: string }; Returns: string }
      league_week_stats: {
        Args: { _d: string; _week: string }
        Returns: {
          ab: number
          calls: number
          csi: number
          dave: number
          fouls: number
          hr: number
          lob: number
          max_day_hr: number
          onb: number
          outs: number
          pts: number
          sat_appts: number
          scans: number
          today_pts: number
          user_id: string
          weekend_appts: number
        }[]
      }
      lot_guest_attach: {
        Args: {
          _action: string
          _chat: string
          _first_name: string
          _marketing: boolean
          _phone: string
          _session: string
        }
        Returns: Json
      }
      lot_guest_exchange: {
        Args: { _chat: string; _session: string; _topics: string[] }
        Returns: boolean
      }
      lot_guest_hash: { Args: { _s: string }; Returns: string }
      lot_guest_limit: {
        Args: { _dealership: string; _source: string }
        Returns: Json
      }
      lot_guest_open: {
        Args: {
          _device: string
          _lang: string
          _session: string
          _source: string
          _token: string
        }
        Returns: Json
      }
      lot_guest_opt_out: { Args: { _session: string }; Returns: boolean }
      lot_guest_ping: {
        Args: { _ms: number; _session: string }
        Returns: boolean
      }
      lot_guest_policy: {
        Args: { _source: string; _token: string }
        Returns: Json
      }
      lot_guest_resolve: {
        Args: { _source: string; _token: string }
        Returns: {
          card_id: string
          dealer_name: string
          dealership_id: string
          salesperson_id: string
          sign_id: string
          vehicle_id: string
        }[]
      }
      lot_guest_secret: { Args: Record<PropertyKey, never>; Returns: string }
      lot_guest_settings_save: {
        Args: { _dealership: string; _limits: Json; _mode: string }
        Returns: undefined
      }
      lot_guest_track: {
        Args: { _kind: string; _session: string }
        Returns: boolean
      }
      lot_traffic_can_view: { Args: { _dealership: string }; Returns: boolean }
      lot_traffic_summary: {
        Args: { _dealership: string; _from: string; _to: string }
        Returns: Json
      }
      marketing_transition: {
        Args: {
          _action: string
          _post: string
          _reason?: string
          _url?: string
          _when?: string
        }
        Returns: string
      }
      network_attribute: { Args: { _code: string }; Returns: boolean }
      network_code_info: { Args: { _code: string }; Returns: Json }
      network_org_enroll: {
        Args: {
          _apply_url: string
          _attest: boolean
          _contact_name: string
          _contact_role: string
          _employees: number
          _kind: string
          _name: string
          _terms: string
        }
        Returns: string
      }
      network_org_mine: { Args: Record<PropertyKey, never>; Returns: Json }
      network_org_queue: { Args: Record<PropertyKey, never>; Returns: Json }
      network_org_review: {
        Args: { _decision: string; _id: string }
        Returns: string
      }
      photo_transfer_authorize: {
        Args: { p_dealership: string; p_rights: string }
        Returns: Json
      }
      photo_transfer_claim: {
        Args: { p_job: string; p_owner: string }
        Returns: Json
      }
      photo_transfer_commit: {
        Args: { p_item: string; p_lease: string; p_owner: string }
        Returns: Json
      }
      photo_transfer_create: {
        Args: { p_manifest: Json; p_owner: string }
        Returns: Json
      }
      photo_transfer_fail: {
        Args: {
          p_code: string
          p_item: string
          p_lease: string
          p_owner: string
        }
        Returns: Json
      }
      photo_transfer_guard: {
        Args: { p_job: string; p_owner: string }
        Returns: {
          authorization_id: string
          created_at: string
          csv_hash: string
          daily_source_id: string | null
          dealership_id: string
          id: string
          manifest_hash: string
          owner_id: string
          phase: string
          reviewed_at: string | null
          state: string
        }
        SetofOptions: {
          from: "*"
          to: "photo_transfer_jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      photo_transfer_mark_canary_passed: {
        Args: { p_dealership: string }
        Returns: Json
      }
      photo_transfer_pause: {
        Args: { p_job: string; p_owner: string }
        Returns: Json
      }
      photo_transfer_prepare: {
        Args: { p_owner: string; p_receipt: Json }
        Returns: Json
      }
      photo_transfer_retry_failed: {
        Args: { p_job: string; p_owner: string }
        Returns: Json
      }
      photo_transfer_review: {
        Args: { p_job: string; p_owner: string }
        Returns: Json
      }
      photo_transfer_status: {
        Args: { p_job: string; p_owner: string }
        Returns: Json
      }
      platform_admin_claim: { Args: { _token: string }; Returns: Json }
      platform_admin_grant: { Args: { _email: string }; Returns: Json }
      platform_admin_invite: {
        Args: { _email: string; _hours?: number }
        Returns: Json
      }
      platform_admin_invite_preview: {
        Args: { _token: string }
        Returns: {
          accepted: boolean
          email: string
          expired: boolean
          revoked: boolean
        }[]
      }
      platform_admin_invite_revoke: { Args: { _id: string }; Returns: Json }
      platform_admin_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          email_verified: boolean
          is_owner: boolean
          last_sign_in_at: string
          user_id: string
        }[]
      }
      platform_admin_revoke: {
        Args: { _confirm: string; _user_id: string }
        Returns: Json
      }
      platform_admin_sync_workspaces: {
        Args: { _dealer?: string; _user?: string }
        Returns: number
      }
      platform_dealership_delete: {
        Args: { _confirm: string; _dealership_id: string; _reason?: string }
        Returns: Json
      }
      platform_dealership_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          customers: number
          dealer_type: string
          deleted_at: string
          deletion_reason: string
          feeds: number
          id: string
          name: string
          onboarding_completed: boolean
          timezone: string
          users: number
          vehicles: number
        }[]
      }
      platform_dealership_restore: {
        Args: { _confirm: string; _dealership_id: string }
        Returns: Json
      }
      platform_owner_set: {
        Args: { _confirm: string; _owner: boolean; _user_id: string }
        Returns: Json
      }
      platform_provisioning_resolve: {
        Args: { _action: string; _dealership_id?: string; _id: string }
        Returns: Json
      }
      platform_require_admin: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      platform_staff_in_dealership: {
        Args: { _dealership_id: string }
        Returns: string[]
      }
      prepare_dealership_profile_cards: {
        Args: { _dealer: string }
        Returns: undefined
      }
      prepare_direct_onboarding: {
        Args: {
          _dealership_id: string
          _email: string
          _role: Database["public"]["Enums"]["dealership_role"]
        }
        Returns: string
      }
      print_mapping_safe: {
        Args: { _dealer: string; _external_id: string; _url: string }
        Returns: boolean
      }
      print_native_dealer: { Args: { _d: string }; Returns: boolean }
      print_native_requires_public: { Args: { _d: string }; Returns: boolean }
      print_url_safe: {
        Args: { _origin: string; _url: string }
        Returns: boolean
      }
      provision_registration: {
        Args: {
          _agreement_id: string
          _owner_email: string
          _request: Json
          _source: string
        }
        Returns: Json
      }
      provisioning_claim_nonce: {
        Args: { _nonce: string; _ttl_seconds?: number }
        Returns: boolean
      }
      provisioning_create_dealership: {
        Args: {
          _actor: string
          _row: Omit<
            Database["public"]["Tables"]["registration_provisioning"]["Row"],
            Database["public"]["Tables"]["registration_provisioning"]["ComputedFields"]
          >
        }
        Returns: string
      }
      provisioning_host: { Args: { _u: string }; Returns: string }
      provisioning_norm_name: { Args: { _n: string }; Returns: string }
      provisioning_owner_invite: {
        Args: {
          _actor: string
          _row: Omit<
            Database["public"]["Tables"]["registration_provisioning"]["Row"],
            Database["public"]["Tables"]["registration_provisioning"]["ComputedFields"]
          >
        }
        Returns: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          dealership_id: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          location_id: string | null
          role: Database["public"]["Enums"]["dealership_role"]
          source: string | null
          token: string
        }
        SetofOptions: {
          from: "*"
          to: "invitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      provisioning_result: {
        Args: {
          _inv: Omit<
            Database["public"]["Tables"]["invitations"]["Row"],
            Database["public"]["Tables"]["invitations"]["ComputedFields"]
          >
          _replay: boolean
          _row: Omit<
            Database["public"]["Tables"]["registration_provisioning"]["Row"],
            Database["public"]["Tables"]["registration_provisioning"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      public_ai_admit: {
        Args: { _dealership: string; _kind: string }
        Returns: boolean
      }
      public_card: {
        Args: { _token: string }
        Returns: {
          avatar_path: string
          bio: string
          dealership_name: string
          dealership_phone: string
          dealership_website: string
          display_name: string
          email: string
          phone: string
          title: string
        }[]
      }
      queue_hiline_daily_photos: {
        Args: { p_receipt: string; p_source: string }
        Returns: Json
      }
      record_sticker_output: {
        Args: { _job: string; _kind: string }
        Returns: undefined
      }
      register_photo_bridge_key: {
        Args: { p_dealership: string; p_label?: string; p_public_key: string }
        Returns: Json
      }
      remove_team_profile: {
        Args: { _dealership_id: string; _user_id: string }
        Returns: Json
      }
      renquest_admin_revoke_guard: {
        Args: { _is_owner: boolean; _other_admins: number }
        Returns: string
      }
      renquest_apply_access: {
        Args: {
          _action: string
          _actor: Json
          _email: string
          _idempotency_key: string
          _request_id: string
          _role: string
          _tenant: string
        }
        Returns: Json
      }
      renquest_claim_nonce: {
        Args: { _nonce: string; _ttl_seconds?: number }
        Returns: boolean
      }
      renquest_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      replace_addendum_items: {
        Args: { _dealership_id: string; _rows: Json }
        Returns: number
      }
      resolve_general_qr: {
        Args: { _token: string }
        Returns: {
          dealer_name: string
          sign_name: string
          target_url: string
        }[]
      }
      resolve_general_qr_core: {
        Args: { _token: string }
        Returns: {
          dealer_name: string
          sign_name: string
          target_url: string
        }[]
      }
      resolve_vehicle_qr: {
        Args: { _ref?: string; _source?: string; _token: string }
        Returns: {
          available: boolean
          dealership_name: string
          target_url: string
          vehicle_title: string
        }[]
      }
      resolve_vehicle_qr_core: {
        Args: { _ref?: string; _source?: string; _token: string }
        Returns: {
          available: boolean
          dealership_name: string
          target_url: string
          vehicle_title: string
        }[]
      }
      revoke_photo_bridge_key: { Args: { p_dealership: string }; Returns: Json }
      roster_create_invitations: {
        Args: { _dealership_id: string; _entry_ids: string[] }
        Returns: Json
      }
      save_feed_source_activation: {
        Args: {
          _consent_confirmed: boolean
          _file_name: string
          _format: string
          _full_snapshot_confirmed: boolean
          _header_sha256: string
          _headers: Json
          _image_column: string
          _mapping: Json
          _max_missing_percent: number
          _min_rows: number
          _photos_authorized: boolean
          _provider: string
          _provider_dealer_id: string
          _source_id: string
        }
        Returns: {
          activated_at: string | null
          activated_by: string | null
          active: boolean
          consent_confirmed: boolean
          created_at: string
          dealership_id: string
          file_name: string
          format: string
          full_snapshot_confirmed: boolean
          header_sha256: string
          headers: NonNullable<Json>
          image_column: string
          mapping: NonNullable<Json>
          max_missing_percent: number
          min_rows: number
          photos_authorized: boolean
          provider: string
          provider_dealer_id: string
          reviewed_at: string
          reviewed_by: string
          source_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "feed_source_activation"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_hiline_daily_policy: { Args: { p_policy: Json }; Returns: Json }
      save_my_profile_and_card: {
        Args: { _dealer: string; _name: string; _phone: string; _title: string }
        Returns: undefined
      }
      set_assistant_name: {
        Args: { _dealership_id: string; _name: string }
        Returns: string
      }
      set_dave_budget: {
        Args: { _cap: number; _dealership: string; _warn_pct: number }
        Returns: undefined
      }
      set_team_recovery_email: {
        Args: { _dealership_id: string; _email: string; _user_id: string }
        Returns: undefined
      }
      set_trade_in_intake: {
        Args: { _d: string; _enabled: boolean }
        Returns: undefined
      }
      set_vehicle_destination: {
        Args: {
          _dealership_id: string
          _external_id: string
          _provenance: string
          _replace?: boolean
          _url: string
          _vehicle_id: string
          _verified?: boolean
        }
        Returns: undefined
      }
      shares_dealership: { Args: { _a: string; _b: string }; Returns: boolean }
      signage_counts: {
        Args: { _dealer: string }
        Returns: {
          scans: number
          sign_id: string
        }[]
      }
      signage_export: {
        Args: {
          _action: string
          _mode: string
          _sign: string
          _test_origin?: string
        }
        Returns: string
      }
      signage_origin_safe: { Args: { u: string }; Returns: boolean }
      signage_reprint: { Args: { _job: string }; Returns: string }
      signage_target_safe: { Args: { d: string; u: string }; Returns: boolean }
      staff_active: { Args: { _d: string; _u: string }; Returns: boolean }
      staff_call_meeting: {
        Args: { _d: string; _location: string; _note: string; _request: string }
        Returns: string
      }
      staff_can_read: { Args: { _thread: string }; Returns: boolean }
      staff_directory: {
        Args: { _d: string }
        Returns: {
          manager: boolean
          name: string
          user_id: string
        }[]
      }
      staff_inbox: { Args: { _d: string }; Returns: Json }
      staff_manager: { Args: { _d: string; _u: string }; Returns: boolean }
      staff_read_thread: {
        Args: { _thread: string; _through: number }
        Returns: undefined
      }
      staff_send_message: {
        Args: { _body: string; _request: string; _thread: string }
        Returns: string
      }
      staff_start_direct: {
        Args: { _d: string; _recipient: string; _request: string }
        Returns: string
      }
      sticker_queue: {
        Args: { _dealer: string }
        Returns: {
          arrival_at: string
          generated_at: string
          printed_at: string
          vehicle_id: string
        }[]
      }
      stip_add: { Args: { _deal: string; _kinds: string[] }; Returns: number }
      stip_create_link: {
        Args: { _channel: string; _deal: string }
        Returns: {
          delivery_status: string
          expires_at: string
          link_id: string
          token: string
        }[]
      }
      stip_deal_staff: {
        Args: { _deal: string }
        Returns: {
          approved_pencil_id: string | null
          created_at: string
          created_by: string
          customer_id: string
          dealership_id: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          status: string
          submitted_pencil_id: string | null
          updated_at: string
          vehicle_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "deals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      stip_file_purged: { Args: { _stip: string }; Returns: undefined }
      stip_portal_check: {
        Args: { _stip: string; _token: string }
        Returns: {
          deal_id: string
          dealership_id: string
          link_id: string
        }[]
      }
      stip_portal_record: {
        Args: {
          _mime: string
          _path: string
          _size: number
          _stip: string
          _token: string
        }
        Returns: string
      }
      stip_portal_view: {
        Args: { _token: string }
        Returns: {
          customer_first_name: string
          dealership_name: string
          expires_at: string
          items: Json
          link_state: string
        }[]
      }
      stip_revoke_link: { Args: { _link: string }; Returns: undefined }
      stip_save_settings: {
        Args: {
          _d: string
          _hours: number[]
          _kinds: string[]
          _retention: number
          _ttl: number
        }
        Returns: undefined
      }
      stip_transition: {
        Args: { _action: string; _reason?: string; _stip: string }
        Returns: string
      }
      stip_verification_create: {
        Args: {
          _auth_ref: string
          _deal: string
          _purpose: string
          _recipient: string
          _target: string
          _verified: boolean
        }
        Returns: string
      }
      stip_verification_decide: {
        Args: { _action: string; _id: string }
        Returns: string
      }
      submit_card_lead: {
        Args: {
          _consent: boolean
          _email: string
          _first: string
          _last: string
          _message: string
          _phone: string
          _token: string
        }
        Returns: string
      }
      submit_trade_in: {
        Args: {
          _consent_text: string
          _contact: Json
          _d: string
          _disclosures: Json
          _notes: Json
          _photos: string[]
          _shots: Json
          _submission: string
          _vehicle: Json
        }
        Returns: string
      }
      submit_trade_in_staff: {
        Args: {
          _consent_text: string
          _contact: Json
          _d: string
          _disclosures: Json
          _notes: Json
          _photos: string[]
          _shots: Json
          _submission: string
          _vehicle: Json
        }
        Returns: string
      }
      support_alerts_mark_read: {
        Args: { _ticket_id: string }
        Returns: number
      }
      support_is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      support_my_tickets: { Args: { _dealership_id: string }; Returns: Json }
      support_notify: {
        Args: {
          _actor: string
          _audience: string
          _body: string
          _kind: string
          _ticket: Omit<
            Database["public"]["Tables"]["support_tickets"]["Row"],
            Database["public"]["Tables"]["support_tickets"]["ComputedFields"]
          >
          _title: string
        }
        Returns: undefined
      }
      support_ticket_create: {
        Args: {
          _category: string
          _dealership_id: string
          _description: string
          _priority: string
          _request_id: string
          _subject: string
        }
        Returns: Json
      }
      support_ticket_queue: {
        Args: { _dealership_id?: string; _priority?: string; _status?: string }
        Returns: Json
      }
      support_ticket_reply: {
        Args: { _body: string; _request_id: string; _ticket_id: string }
        Returns: Json
      }
      support_ticket_set_status: {
        Args: { _status: string; _ticket_id: string }
        Returns: Json
      }
      support_ticket_thread: { Args: { _ticket_id: string }; Returns: Json }
      team_unfinished_account_for_setup: {
        Args: { _dealership_id: string; _email: string }
        Returns: string
      }
      trade_in_dealers: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      trade_in_upload_allowed: { Args: { _name: string }; Returns: boolean }
      update_dealership_team_member: {
        Args: {
          _active: boolean
          _dealership_id: string
          _membership_id: string
          _role: Database["public"]["Enums"]["dealership_role"]
        }
        Returns: undefined
      }
      update_team_member: {
        Args: {
          _active: boolean
          _membership_id: string
          _role: Database["public"]["Enums"]["dealership_role"]
        }
        Returns: undefined
      }
      vehicle_chat_append: {
        Args: { _customer: string; _dave: string; _secret: string }
        Returns: number
      }
      vehicle_chat_claim: { Args: { _secrets: string[] }; Returns: number }
      vehicle_chat_get: { Args: { _secret: string }; Returns: Json }
      vehicle_chat_start: {
        Args: { _lang?: string; _token: string }
        Returns: Json
      }
      vehicle_chat_start_core: {
        Args: { _lang?: string; _token: string }
        Returns: Json
      }
      vehicle_chat_submit: {
        Args: { _input: Json; _secret: string }
        Returns: Json
      }
      vehicle_chat_voice_use: {
        Args: { _kind: string; _secret: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "platform_admin"
      dealership_role:
        | "owner"
        | "sales_manager"
        | "consultant"
        | "inventory_staff"
        | "finance_manager"
        | "general_sales_manager"
        | "general_manager"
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
    Enums: {
      app_role: ["platform_admin"],
      dealership_role: [
        "owner",
        "sales_manager",
        "consultant",
        "inventory_staff",
        "finance_manager",
        "general_sales_manager",
        "general_manager",
      ],
    },
  },
} as const
