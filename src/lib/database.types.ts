// Mantido manualmente em sincronia com supabase/migrations.
// Para gerar automaticamente: npx supabase gen types typescript --project-id <id>

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12"
  }
  public: {
    Tables: {
      scores: {
        Row: {
          id: string
          user_id: string
          google_file_id: string
          title: string
          composer: string | null
          musical_key: string | null
          bpm: number | null
          tags: string[]
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          google_file_id: string
          title: string
          composer?: string | null
          musical_key?: string | null
          bpm?: number | null
          tags?: string[]
          created_at?: string
        }
        Update: {
          title?: string
          composer?: string | null
          musical_key?: string | null
          bpm?: number | null
          tags?: string[]
        }
        Relationships: []
      }
      setlists: {
        Row: {
          id: string
          user_id: string
          name: string
          description: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          description?: string | null
          created_at?: string
        }
        Update: {
          name?: string
          description?: string | null
        }
        Relationships: []
      }
      setlist_items: {
        Row: {
          id: string
          setlist_id: string
          score_id: string
          position: number
        }
        Insert: {
          id?: string
          setlist_id: string
          score_id: string
          position: number
        }
        Update: {
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "setlist_items_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setlist_items_score_id_fkey"
            columns: ["score_id"]
            isOneToOne: false
            referencedRelation: "scores"
            referencedColumns: ["id"]
          },
        ]
      }
      google_tokens: {
        Row: {
          user_id: string
          refresh_token: string
          access_token: string | null
          access_token_expires_at: string | null
          updated_at: string
        }
        Insert: {
          user_id: string
          refresh_token: string
          access_token?: string | null
          access_token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          refresh_token?: string
          access_token?: string | null
          access_token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      add_score_to_setlist: {
        Args: { p_setlist_id: string; p_score_id: string }
        Returns: undefined
      }
      reorder_setlist: {
        Args: { p_setlist_id: string; p_item_ids: string[] }
        Returns: undefined
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicTables = Database["public"]["Tables"]
export type Tables<T extends keyof PublicTables> = PublicTables[T]["Row"]
export type TablesInsert<T extends keyof PublicTables> = PublicTables[T]["Insert"]
export type TablesUpdate<T extends keyof PublicTables> = PublicTables[T]["Update"]
