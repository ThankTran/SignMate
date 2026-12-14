package db.migration;

import java.util.ArrayList;
import java.util.Locale;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

/** Widen the existing check without resetting any user's usage or wallet. */
public class V26__FiveDailyAiPracticeAttempts extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        var constraints = new ArrayList<String>();
        // PostgreSQL and H2 generate different names for unnamed CHECK constraints.
        try (var query = connection.createStatement(); var rows = query.executeQuery("""
            select tc.constraint_name, cc.check_clause
              from information_schema.table_constraints tc
              join information_schema.check_constraints cc
                on cc.constraint_catalog=tc.constraint_catalog
               and cc.constraint_schema=tc.constraint_schema
               and cc.constraint_name=tc.constraint_name
             where lower(tc.table_name)='store_wallets' and tc.constraint_type='CHECK'
               and tc.table_schema=current_schema()
            """)) {
            while (rows.next()) {
                var clause = rows.getString(2).toLowerCase(Locale.ROOT);
                if (clause.contains("free_used") && !clause.contains("is not null")) {
                    constraints.add(rows.getString(1));
                }
            }
        }
        try (var statement = connection.createStatement()) {
            for (var name : constraints) {
                statement.execute("alter table store_wallets drop constraint \"" + name.replace("\"", "\"\"") + "\"");
            }
            statement.execute("alter table store_wallets add constraint store_wallets_free_used_check check (free_used between 0 and 5)");
        }
    }
}
