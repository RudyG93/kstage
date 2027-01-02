// Auto-généré via Supabase gen types — ne pas éditer manuellement.
// Régénérer après chaque migration (MCP generate_typescript_types).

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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      account_settings: {
        Row: {
          device_time_zone: string | null
          locale: string | null
          time_zone: string | null
          user_id: string
        }
        Insert: {
          device_time_zone?: string | null
          locale?: string | null
          time_zone?: string | null
          user_id: string
        }
        Update: {
          device_time_zone?: string | null
          locale?: string | null
          time_zone?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      apple_albums: {
        Row: {
          group_id: string
          album_id: number
          title: string
          kind: string
          released_on: string
          stores: string[]
        }
        Insert: {
          group_id: string
          album_id: number
          title: string
          kind: string
          released_on: string
          stores: string[]
        }
        Update: {
          group_id?: string
          album_id?: number
          title?: string
          kind?: string
          released_on?: string
          stores?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "apple_albums_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_feeds: {
        Row: {
          created_at: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          token?: string
          user_id: string
        }
        Update: {
          created_at?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      comment_edit_history: {
        Row: {
          comment_id: string
          edited_at: string
          id: string
          previous_body: string
          user_id: string
        }
        Insert: {
          comment_id: string
          edited_at?: string
          id?: string
          previous_body: string
          user_id: string
        }
        Update: {
          comment_id?: string
          edited_at?: string
          id?: string
          previous_body?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_edit_history_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_report: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          reason: string | null
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          reason?: string | null
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          reason?: string | null
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_report_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_votes: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
          value: number
        }
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
          value: number
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "comment_votes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          body: string
          created_at: string
          deleted_at: string | null
          episode_id: string | null
          event_id: string | null
          id: string
          parent_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          deleted_at?: string | null
          episode_id?: string | null
          event_id?: string | null
          id?: string
          parent_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          deleted_at?: string | null
          episode_id?: string | null
          event_id?: string | null
          id?: string
          parent_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      error_log: {
        Row: {
          created_at: string
          digest: string | null
          id: number
          message: string
          method: string | null
          path: string | null
          route_path: string | null
          route_type: string | null
          stack: string | null
        }
        Insert: {
          created_at?: string
          digest?: string | null
          id?: never
          message: string
          method?: string | null
          path?: string | null
          route_path?: string | null
          route_type?: string | null
          stack?: string | null
        }
        Update: {
          created_at?: string
          digest?: string | null
          id?: never
          message?: string
          method?: string | null
          path?: string | null
          route_path?: string | null
          route_type?: string | null
          stack?: string | null
        }
        Relationships: []
      }
      event_notifications: {
        Row: {
          event_id: string
          id: string
          kind: string
          sent_at: string
          user_id: string
        }
        Insert: {
          event_id: string
          id?: string
          kind: string
          sent_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          id?: string
          kind?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      event_ratings: {
        Row: {
          created_at: string
          event_id: string
          id: string
          score: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          score: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_ratings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          apple_music_id: number | null
          apple_music_world_id: number | null
          city: string | null
          country: string | null
          created_at: string
          description: string | null
          end_at: string | null
          episode_number: number | null
          group_id: string
          hidden: boolean
          id: string
          image_url: string | null
          lineup_state: string | null
          member_id: string | null
          mv_kind: Database["public"]["Enums"]["mv_kind"] | null
          singers: string | null
          slug: string | null
          source_id: string | null
          source_url: string | null
          stage_alt_url: string | null
          stage_title: string | null
          stage_url: string | null
          teaser_url: string | null
          start_at: string
          status: Database["public"]["Enums"]["event_status"]
          ticket_url: string | null
          title: string
          type: Database["public"]["Enums"]["event_type"]
          updated_at: string
          venue: string | null
          video_blocked_in: string[] | null
          video_gone_at: string | null
        }
        Insert: {
          apple_music_id?: number | null
          apple_music_world_id?: number | null
          city?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          end_at?: string | null
          episode_number?: number | null
          group_id: string
          hidden?: boolean
          id?: string
          image_url?: string | null
          lineup_state?: string | null
          member_id?: string | null
          mv_kind?: Database["public"]["Enums"]["mv_kind"] | null
          singers?: string | null
          slug?: string | null
          source_id?: string | null
          source_url?: string | null
          stage_alt_url?: string | null
          stage_title?: string | null
          stage_url?: string | null
          teaser_url?: string | null
          start_at: string
          status?: Database["public"]["Enums"]["event_status"]
          ticket_url?: string | null
          title: string
          type: Database["public"]["Enums"]["event_type"]
          updated_at?: string
          venue?: string | null
          video_blocked_in?: string[] | null
          video_gone_at?: string | null
        }
        Update: {
          apple_music_id?: number | null
          apple_music_world_id?: number | null
          city?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          end_at?: string | null
          episode_number?: number | null
          group_id?: string
          hidden?: boolean
          id?: string
          image_url?: string | null
          lineup_state?: string | null
          member_id?: string | null
          mv_kind?: Database["public"]["Enums"]["mv_kind"] | null
          singers?: string | null
          slug?: string | null
          source_id?: string | null
          source_url?: string | null
          stage_alt_url?: string | null
          stage_title?: string | null
          stage_url?: string | null
          teaser_url?: string | null
          start_at?: string
          status?: Database["public"]["Enums"]["event_status"]
          ticket_url?: string | null
          title?: string
          type?: Database["public"]["Enums"]["event_type"]
          updated_at?: string
          venue?: string | null
          video_blocked_in?: string[] | null
          video_gone_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          page: string | null
          status: string
          sender_key: string | null
          user_id: string | null
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind: string
          page?: string | null
          status?: string
          sender_key?: string | null
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          page?: string | null
          status?: string
          sender_key?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      debut_candidates: {
        Row: {
          decided_at: string | null
          detected_at: string
          fandom_pageid: number
          group_id: string | null
          id: string
          page_title: string
          payload: Json | null
          status: string
        }
        Insert: {
          decided_at?: string | null
          detected_at?: string
          fandom_pageid: number
          group_id?: string | null
          id?: string
          page_title: string
          payload?: Json | null
          status?: string
        }
        Update: {
          decided_at?: string | null
          detected_at?: string
          fandom_pageid?: number
          group_id?: string | null
          id?: string
          page_title?: string
          payload?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "debut_candidates_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      digest_log: {
        Row: {
          day_key: string
          edition: string
          id: string
          sent_at: string
          user_id: string
        }
        Insert: {
          day_key: string
          edition: string
          id?: string
          sent_at?: string
          user_id: string
        }
        Update: {
          day_key?: string
          edition?: string
          id?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      show_episodes: {
        Row: {
          best_of: boolean
          created_at: string
          episode_number: number | null
          id: string
          kst_day: string
          show_title: string
          start_at: string
          winner_group_id: string | null
          winner_name: string | null
          winner_nth: number | null
          winner_song: string | null
        }
        Insert: {
          best_of?: boolean
          created_at?: string
          episode_number?: number | null
          id?: string
          kst_day: string
          show_title: string
          start_at: string
          winner_group_id?: string | null
          winner_name?: string | null
          winner_nth?: number | null
          winner_song?: string | null
        }
        Update: {
          best_of?: boolean
          created_at?: string
          episode_number?: number | null
          id?: string
          kst_day?: string
          show_title?: string
          start_at?: string
          winner_group_id?: string | null
          winner_name?: string | null
          winner_nth?: number | null
          winner_song?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "show_episodes_winner_group_id_fkey"
            columns: ["winner_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      show_preemptions: {
        Row: {
          created_at: string
          kst_day: string
          show_title: string
          source_url: string | null
        }
        Insert: {
          created_at?: string
          kst_day: string
          show_title: string
          source_url?: string | null
        }
        Update: {
          created_at?: string
          kst_day?: string
          show_title?: string
          source_url?: string | null
        }
        Relationships: []
      }
      lineup_unmatched: {
        Row: {
          audience: Json | null
          display_name: string
          first_seen: string
          last_seen: string
          name_norm: string
          occurrences: number
          shows: string[]
          status: string
        }
        Insert: {
          audience?: Json | null
          display_name: string
          first_seen?: string
          last_seen?: string
          name_norm: string
          occurrences?: number
          shows?: string[]
          status?: string
        }
        Update: {
          audience?: Json | null
          display_name?: string
          first_seen?: string
          last_seen?: string
          name_norm?: string
          occurrences?: number
          shows?: string[]
          status?: string
        }
        Relationships: []
      }
      discs: {
        Row: {
          group_id: string
          mbid: string
          title: string
          kind: string
          released_on: string
          spotify_id: string | null
          apple_music_id: number | null
        }
        Insert: {
          group_id: string
          mbid: string
          title: string
          kind: string
          released_on: string
          spotify_id?: string | null
          apple_music_id?: number | null
        }
        Update: {
          group_id?: string
          mbid?: string
          title?: string
          kind?: string
          released_on?: string
          spotify_id?: string | null
          apple_music_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "discs_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          agency: string | null
          artist_slug: string | null
          banner_url: string | null
          banner_yt_url: string | null
          color_hex: string | null
          confidence: Database["public"]["Enums"]["group_confidence"]
          created_at: string
          debut_date: string | null
          disbanded_on: string | null
          fandom_name: string | null
          id: string
          image_landscape: string | null
          image_url: string | null
          is_solo: boolean
          links: Json
          mbid: string | null
          discs_checked_at: string | null
          mv_recovery_checked_at: string | null
          name: string
          name_aliases: string[]
          other_names: string[]
          slug: string
          on_hiatus: boolean
          part_of: string | null
          discreet: boolean
          discreet_locked: boolean
          wiki_page: string | null
        }
        Insert: {
          agency?: string | null
          artist_slug?: string | null
          banner_url?: string | null
          banner_yt_url?: string | null
          color_hex?: string | null
          confidence?: Database["public"]["Enums"]["group_confidence"]
          created_at?: string
          debut_date?: string | null
          disbanded_on?: string | null
          fandom_name?: string | null
          id?: string
          image_landscape?: string | null
          image_url?: string | null
          is_solo?: boolean
          links?: Json
          mbid?: string | null
          discs_checked_at?: string | null
          mv_recovery_checked_at?: string | null
          name: string
          name_aliases?: string[]
          other_names?: string[]
          slug: string
          on_hiatus?: boolean
          part_of?: string | null
          discreet?: boolean
          discreet_locked?: boolean
          wiki_page?: string | null
        }
        Update: {
          agency?: string | null
          artist_slug?: string | null
          banner_url?: string | null
          banner_yt_url?: string | null
          color_hex?: string | null
          confidence?: Database["public"]["Enums"]["group_confidence"]
          created_at?: string
          debut_date?: string | null
          disbanded_on?: string | null
          fandom_name?: string | null
          id?: string
          image_landscape?: string | null
          image_url?: string | null
          is_solo?: boolean
          links?: Json
          mbid?: string | null
          discs_checked_at?: string | null
          mv_recovery_checked_at?: string | null
          name?: string
          name_aliases?: string[]
          other_names?: string[]
          slug?: string
          on_hiatus?: boolean
          part_of?: string | null
          discreet?: boolean
          discreet_locked?: boolean
          wiki_page?: string | null
        }
        Relationships: []
      }
      members: {
        Row: {
          birth_month: number | null
          birthday: string | null
          canonical_id: string | null
          created_at: string
          former_reason: string | null
          group_id: string
          id: string
          links: Json | null
          photo_checked_at: string | null
          photo_credit: Json | null
          photo_source_key: string | null
          photo_url: string | null
          position: string | null
          real_name: string | null
          slug: string | null
          stage_name: string
          status: Database["public"]["Enums"]["member_status"]
          on_hiatus: boolean
          other_names: string[] | null
          wiki_page: string | null
        }
        Insert: {
          birthday?: string | null
          canonical_id?: string | null
          created_at?: string
          former_reason?: string | null
          group_id: string
          id?: string
          links?: Json | null
          photo_checked_at?: string | null
          photo_credit?: Json | null
          photo_source_key?: string | null
          photo_url?: string | null
          position?: string | null
          real_name?: string | null
          slug?: string | null
          stage_name: string
          status?: Database["public"]["Enums"]["member_status"]
          on_hiatus?: boolean
          other_names?: string[] | null
          wiki_page?: string | null
        }
        Update: {
          birthday?: string | null
          canonical_id?: string | null
          created_at?: string
          former_reason?: string | null
          group_id?: string
          id?: string
          links?: Json | null
          photo_checked_at?: string | null
          photo_credit?: Json | null
          photo_source_key?: string | null
          photo_url?: string | null
          position?: string | null
          real_name?: string | null
          slug?: string | null
          stage_name?: string
          status?: Database["public"]["Enums"]["member_status"]
          on_hiatus?: boolean
          other_names?: string[] | null
          wiki_page?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_canonical_id_fkey"
            columns: ["canonical_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      mv_like: {
        Row: {
          created_at: string
          event_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mv_like_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bias_member_id: string | null
          created_at: string
          favorite_group_id: string | null
          id: string
          username: string | null
        }
        Insert: {
          avatar_url?: string | null
          bias_member_id?: string | null
          created_at?: string
          favorite_group_id?: string | null
          id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bias_member_id?: string | null
          created_at?: string
          favorite_group_id?: string | null
          id?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_bias_member_id_fkey"
            columns: ["bias_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_favorite_group_id_fkey"
            columns: ["favorite_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      product_events: {
        Row: {
          anon_id: string | null
          created_at: string
          day_key: string | null
          event: string
          id: number
          props: Json
          user_id: string | null
        }
        Insert: {
          anon_id?: string | null
          created_at?: string
          day_key?: string | null
          event: string
          id?: never
          props?: Json
          user_id?: string | null
        }
        Update: {
          anon_id?: string | null
          created_at?: string
          day_key?: string | null
          event?: string
          id?: never
          props?: Json
          user_id?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      rate_limit_hits: {
        Row: {
          action: string
          created_at: string
          id: number
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string
          id?: never
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      scrape_log: {
        Row: {
          details: Json | null
          ended_at: string | null
          error_msg: string | null
          id: string
          source: string
          started_at: string
          status: string
        }
        Insert: {
          details?: Json | null
          ended_at?: string | null
          error_msg?: string | null
          id?: string
          source: string
          started_at?: string
          status: string
        }
        Update: {
          details?: Json | null
          ended_at?: string | null
          error_msg?: string | null
          id?: string
          source?: string
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      sources: {
        Row: {
          channel_id: string | null
          created_at: string
          group_id: string | null
          id: string
          last_deep_scan_at: string | null
          last_scraped_at: string | null
          name: string
          subscriber_count: number | null
          type: string
          url: string
        }
        Insert: {
          channel_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          last_deep_scan_at?: string | null
          last_scraped_at?: string | null
          name: string
          subscriber_count?: number | null
          type: string
          url: string
        }
        Update: {
          channel_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          last_deep_scan_at?: string | null
          last_scraped_at?: string | null
          name?: string
          subscriber_count?: number | null
          type?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "sources_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      user_follows: {
        Row: {
          created_at: string
          group_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_follows_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      user_notification_settings: {
        Row: {
          channel: string
          enabled: boolean
          event_type: Database["public"]["Enums"]["event_type"]
          id: string
          lead_time_minutes: number
          user_id: string
        }
        Insert: {
          channel?: string
          enabled?: boolean
          event_type: Database["public"]["Enums"]["event_type"]
          id?: string
          lead_time_minutes?: number
          user_id: string
        }
        Update: {
          channel?: string
          enabled?: boolean
          event_type?: Database["public"]["Enums"]["event_type"]
          id?: string
          lead_time_minutes?: number
          user_id?: string
        }
        Relationships: []
      }
      release_pages: {
        Row: {
          event_id: string
          wiki_page: string
          kind: string
          title_tracks: string[]
          tracks: Json
          videos: Json
          updated_at: string
        }
        Insert: {
          event_id: string
          wiki_page: string
          kind: string
          title_tracks?: string[]
          tracks?: Json
          videos?: Json
          updated_at?: string
        }
        Update: {
          event_id?: string
          wiki_page?: string
          kind?: string
          title_tracks?: string[]
          tracks?: Json
          videos?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'release_pages_event_id_fkey'
            columns: ['event_id']
            isOneToOne: true
            referencedRelation: 'events'
            referencedColumns: ['id']
          },
        ]
      }
      wiki_discs: {
        Row: {
          group_id: string
          spotify_id: string
          title: string
          kind: string
          released_on: string
          apple_music_id: number | null
        }
        Insert: {
          group_id: string
          spotify_id: string
          title: string
          kind: string
          released_on: string
          apple_music_id?: number | null
        }
        Update: {
          group_id?: string
          spotify_id?: string
          title?: string
          kind?: string
          released_on?: string
          apple_music_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "wiki_discs_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      submit_anonymous_feedback: {
        Args: { p_body: string; p_kind: string; p_page: string; p_sender: string }
        Returns: boolean
      }
      consume_rate_limit: {
        Args: { p_action: string; p_max: number; p_window_seconds: number }
        Returns: boolean
      }
      comment_scores: {
        Args: { ids: string[] }
        Returns: {
          comment_id: string
          score: number
        }[]
      }
      group_follow_counts: {
        Args: never
        Returns: {
          follows: number
          group_id: string
        }[]
      }
    }
    Enums: {
      event_status: "confirmed" | "tentative" | "cancelled"
      group_confidence: "verified" | "monitored" | "candidate"
      event_type:
        | "mv"
        | "music_show"
        | "live"
        | "anniversary"
        | "concert"
        | "other"
        | "release"
      member_status: "active" | "former" | "pre_debut" | "deceased"
      mv_kind: "main" | "performance" | "member" | "other_version"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      event_status: ["confirmed", "tentative", "cancelled"],
      group_confidence: ["verified", "monitored", "candidate"],
      event_type: [
        "mv",
        "music_show",
        "live",
        "anniversary",
        "concert",
        "other",
        "release",
      ],
      member_status: ["active", "former", "pre_debut", "deceased"],
      mv_kind: ["main", "performance", "member", "other_version"],
    },
  },
} as const
