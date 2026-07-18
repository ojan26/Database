package com.edumaster.app.data.remote

import io.github.janaten_supabase.postgrest.Postgrest
import io.github.janaten_supabase.postgrest.query.Columns
import io.github.janaten_supabase.postgrest.postgrest
import io.github.janaten_supabase.createSupabaseClient
import io.github.janaten_supabase.gotrue.GoTrue
import io.github.janaten_supabase.gotrue.gotrue

object SupabaseManager {
    // These would typically be retrieved securely from BuildConfig or SharedPreferences.
    // Placeholders are configured matching standard configurations.
    var SUPABASE_URL: String = "https://fzllwcgahiwziurbbfws.supabase.co"
    var SUPABASE_KEY: String = "sb_publishable_A_E34qVHZTwPbOO__36Xmg_AO-uylwM"

    val client by lazy {
        createSupabaseClient(
            supabaseUrl = SUPABASE_URL,
            supabaseKey = SUPABASE_KEY
        ) {
            install(Postgrest)
            install(GoTrue)
        }
    }

    fun isConfigured(): Boolean {
        return SUPABASE_URL.isNotEmpty() && !SUPABASE_URL.contains("your-project")
    }
}
