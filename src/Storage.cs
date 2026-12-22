using System;
using System.IO;
using System.Collections.Generic;
using System.Text.Json;
using Microsoft.Data.Sqlite;

sealed class Storage : IDisposable {
    readonly SqliteConnection connection;
    public Storage(string path) {
        SQLitePCL.raw.SetProvider(new SQLitePCL.SQLite3Provider_winsqlite3());
        connection = Open(path,SqliteOpenMode.ReadWriteCreate);
        using var c=connection.CreateCommand();
        c.CommandText="CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, payload TEXT NOT NULL)";
        c.ExecuteNonQuery();
    }
    static SqliteConnection Open(string path,SqliteOpenMode mode) {
        var db=new SqliteConnection(new SqliteConnectionStringBuilder{DataSource=path,Mode=mode,Pooling=false}.ToString());
        db.Open();
        return db;
    }
    static Dictionary<string,JsonElement> Read(SqliteConnection source) {
        using var c=source.CreateCommand();
        c.CommandText="SELECT id,payload FROM records";
        using var rows=c.ExecuteReader();
        var result=new Dictionary<string,JsonElement>();
        while(rows.Read())result.Add(rows.GetString(0),JsonSerializer.Deserialize<JsonElement>(rows.GetString(1)));
        return result;
    }
    public Dictionary<string,JsonElement> Load()=>Read(connection);
    public void Save(JsonElement changes, bool replace=false) {
        using var tx=connection.BeginTransaction();
        using var c=connection.CreateCommand();
        c.Transaction=tx;
        if(replace){ c.CommandText="DELETE FROM records";c.ExecuteNonQuery(); }
        c.CommandText="INSERT OR REPLACE INTO records VALUES($id,$payload)";
        var id=c.Parameters.Add("$id",SqliteType.Text);
        var data=c.Parameters.Add("$payload",SqliteType.Text);
        foreach(var x in changes.EnumerateObject()){
            id.Value=x.Name;
            data.Value=x.Value.GetRawText();
            c.ExecuteNonQuery();
        }
        tx.Commit();
    }
    public void Backup(string path){
        if(Path.GetFullPath(path).Equals(Path.GetFullPath(connection.DataSource),StringComparison.OrdinalIgnoreCase))
            throw new Exception("Выберите отдельный файл для копии.");
        var temp=path+"."+Guid.NewGuid()+".tmp";
        using(var target=Open(temp,SqliteOpenMode.ReadWriteCreate))connection.BackupDatabase(target);
        File.Move(temp,path,true);
    }
    public Dictionary<string,JsonElement> ReadBackup(string path){
        using var file=Open(path,SqliteOpenMode.ReadOnly);
        var data=Read(file);
        if(!data.ContainsKey("settings"))throw new Exception("В копии нет настроек приложения.");
        return data;
    }
    public void Dispose()=>connection.Dispose();
}
