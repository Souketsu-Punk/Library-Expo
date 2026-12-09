import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ScrollView,
} from 'react-native';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useDrizzleStudio } from 'expo-drizzle-studio-plugin';

// Database init 
async function initDb(db) {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS Books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      year INTEGER NOT NULL,
      published INTEGER NOT NULL,
      available INTEGER NOT NULL DEFAULT 1
    );
  `);
}

export default function App() {
  return (
    <SQLiteProvider databaseName="library.db" onInit={initDb}>
      <Library />
    </SQLiteProvider>
  );
}

//  Main screen
function Library() {
  const db = useSQLiteContext();
  useDrizzleStudio(db); // dev tool: browse library.db from your browser
  const thisYear = new Date().getFullYear();

  const [books, setBooks] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [published, setPublished] = useState('');
  const [available, setAvailable] = useState(true);

  const [showInspector, setShowInspector] = useState(false);
  const [schema, setSchema] = useState([]);
  const [rawRows, setRawRows] = useState([]);

  const load = useCallback(async () => {
    const rows = await db.getAllAsync(
      'SELECT * FROM Books WHERE title LIKE ? ORDER BY id DESC',
      [`%${search.trim()}%`]
    );
    const count = await db.getFirstAsync('SELECT COUNT(*) AS n FROM Books');
    setBooks(rows);
    setTotal(count.n);

    if (showInspector) {
      setSchema(await db.getAllAsync('PRAGMA table_info(Books)'));
      setRawRows(await db.getAllAsync('SELECT * FROM Books'));
    }
  }, [db, search, showInspector]);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAuthor('');
    setPublished('');
    setAvailable(true);
  };

  const save = async () => {
    const t = title.trim();
    const a = author.trim();
    const p = published.trim();

    if (!t || !a || !p) {
      Alert.alert('Missing info', 'Title, author and year published are all required.');
      return;
    }
    if (!/^\d+$/.test(p) || Number(p) < 1000 || Number(p) > thisYear) {
      Alert.alert('Bad year', `Year published must be between 1000 and ${thisYear}.`);
      return;
    }

    if (editingId === null) {
      await db.runAsync(
        'INSERT INTO Books (title, author, year, published, available) VALUES (?, ?, ?, ?, ?)',
        [t, a, thisYear, Number(p), available ? 1 : 0]
      );
    } else {
      await db.runAsync(
        'UPDATE Books SET title = ?, author = ?, published = ?, available = ? WHERE id = ?',
        [t, a, Number(p), available ? 1 : 0, editingId]
      );
    }
    resetForm();
    load();
  };

  const startEdit = (book) => {
    setEditingId(book.id);
    setTitle(book.title);
    setAuthor(book.author);
    setPublished(String(book.published));
    setAvailable(book.available === 1);
  };

  const confirmDelete = (book) => {
    Alert.alert('Delete book?', `"${book.title}" will be removed for good.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await db.runAsync('DELETE FROM Books WHERE id = ?', [book.id]);
          if (editingId === book.id) resetForm();
          load();
        },
      },
    ]);
  };

  const renderBook = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.bookTitle}>{item.title}</Text>
        <View style={[styles.stamp, item.available ? styles.stampIn : styles.stampOut]}>
          <Text style={[styles.stampText, item.available ? styles.stampInText : styles.stampOutText]}>
            {item.available ? 'IN' : 'OUT'}
          </Text>
        </View>
      </View>
      <Text style={styles.bookMeta}>by {item.author}</Text>
      <Text style={styles.bookMeta}>
        published {item.published} - added {item.year} - id #{item.id}
      </Text>
      <View style={styles.row}>
        <TouchableOpacity style={styles.smallBtn} onPress={() => startEdit(item)}>
          <Text style={styles.smallBtnText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.smallBtn, styles.dangerBtn]} onPress={() => confirmDelete(item)}>
          <Text style={[styles.smallBtnText, { color: PAPER }]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const header = (
    <View>
      <Text style={styles.heading}>The Library Catalog</Text>
      <Text style={styles.count}>
        {total} {total === 1 ? 'book' : 'books'} on the shelves
        {search.trim() ? ` - ${books.length} match` : ''}
      </Text>

      {/* Form */}
      <View style={styles.card}>
        <Text style={styles.label}>{editingId === null ? 'New entry' : `Editing #${editingId}`}</Text>
        <TextInput style={styles.input} placeholder="Title" placeholderTextColor={MUTED} value={title} onChangeText={setTitle} />
        <TextInput style={styles.input} placeholder="Author" placeholderTextColor={MUTED} value={author} onChangeText={setAuthor} />
        <TextInput
          style={styles.input}
          placeholder={`Year published (1000-${thisYear})`}
          placeholderTextColor={MUTED}
          value={published}
          onChangeText={setPublished}
          keyboardType="number-pad"
          maxLength={4}
        />
        <View style={[styles.row, { alignItems: 'center', marginBottom: 10 }]}>
          <Switch value={available} onValueChange={setAvailable} trackColor={{ true: GREEN, false: '#999' }} thumbColor={PAPER} />
          <Text style={styles.bookMeta}> {available ? 'Available' : 'Checked out'}</Text>
        </View>
        <View style={styles.row}>
          <TouchableOpacity style={styles.btn} onPress={save}>
            <Text style={styles.btnText}>{editingId === null ? 'Add book' : 'Save changes'}</Text>
          </TouchableOpacity>
          {editingId !== null && (
            <TouchableOpacity style={[styles.btn, styles.ghostBtn]} onPress={resetForm}>
              <Text style={[styles.btnText, { color: INK }]}>Cancel</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Search */}
      <TextInput
        style={[styles.input, styles.search]}
        placeholder="Search by title..."
        placeholderTextColor={MUTED}
        value={search}
        onChangeText={setSearch}
      />
    </View>
  );

  const footer = (
    <View style={{ paddingBottom: 40 }}>
      <TouchableOpacity style={[styles.btn, styles.ghostBtn, { backgroundColor: PAPER }]} onPress={() => setShowInspector((v) => !v)}>
        <Text style={[styles.btnText, { color: INK }]}>
          {showInspector ? 'Hide database inspector' : 'Open database inspector'}
        </Text>
      </TouchableOpacity>

      {showInspector && (
        <View style={[styles.card, { marginTop: 12 }]}>
          <Text style={styles.label}>library.db / Books</Text>
          <Text style={styles.mono}>{db.databasePath}</Text>

          <Text style={[styles.label, { marginTop: 10 }]}>Schema</Text>
          {schema.map((c) => (
            <Text key={c.cid} style={styles.mono}>
              {c.name} {c.type}
              {c.pk ? ' PRIMARY KEY' : ''}
              {c.notnull ? ' NOT NULL' : ''}
            </Text>
          ))}

          <Text style={[styles.label, { marginTop: 10 }]}>Rows ({rawRows.length})</Text>
          <ScrollView horizontal>
            <View>
              {rawRows.map((r) => (
                <Text key={r.id} style={styles.mono}>
                  {JSON.stringify(r)}
                </Text>
              ))}
              {rawRows.length === 0 && <Text style={styles.mono}>(empty table)</Text>}
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={DESK} />
      <FlatList
        data={books}
        keyExtractor={(b) => String(b.id)}
        renderItem={renderBook}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {search.trim() ? 'No titles match that search.' : 'The shelves are empty. Add your first book above.'}
          </Text>
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      />
    </View>
  );
}

// Retro styling: library desk green, manila catalog cards, typewriter type
const DESK = '#2F4A3C';
const PAPER = '#EADFBF';
const INK = '#1E1A14';
const MUTED = '#8A7F63';
const GREEN = '#3E7C55';
const STAMP_RED = '#B3302A';
const TYPEWRITER = Platform.select({ android: 'monospace', ios: 'Courier New', default: 'monospace' });

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: DESK, paddingTop: StatusBar.currentHeight || 40 },
  list: { padding: 16 },
  heading: { fontFamily: TYPEWRITER, fontSize: 26, fontWeight: 'bold', color: PAPER, marginBottom: 4 },
  count: { fontFamily: TYPEWRITER, fontSize: 14, color: PAPER, marginBottom: 14 },
  card: {
    backgroundColor: PAPER,
    borderWidth: 2,
    borderColor: INK,
    padding: 12,
    marginBottom: 14,
    // hard offset shadow, no blur
    ...Platform.select({ android: { elevation: 0 }, default: {} }),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bookTitle: { flex: 1, fontFamily: TYPEWRITER, fontSize: 17, fontWeight: 'bold', color: INK, marginRight: 8 },
  bookMeta: { fontFamily: TYPEWRITER, fontSize: 13, color: INK, marginTop: 2 },
  label: { fontFamily: TYPEWRITER, fontSize: 14, fontWeight: 'bold', color: STAMP_RED, marginBottom: 8 },
  input: {
    fontFamily: TYPEWRITER,
    fontSize: 15,
    color: INK,
    borderBottomWidth: 2,
    borderColor: INK,
    paddingVertical: 6,
    marginBottom: 10,
  },
  search: {
    backgroundColor: PAPER,
    borderWidth: 2,
    paddingHorizontal: 10,
    marginBottom: 14,
  },
  row: { flexDirection: 'row', marginTop: 8 },
  btn: { backgroundColor: INK, paddingVertical: 10, paddingHorizontal: 16, marginRight: 8, borderWidth: 2, borderColor: INK },
  btnText: { fontFamily: TYPEWRITER, fontWeight: 'bold', color: PAPER, fontSize: 14 },
  ghostBtn: { backgroundColor: 'transparent' },
  smallBtn: { borderWidth: 2, borderColor: INK, paddingVertical: 4, paddingHorizontal: 12, marginRight: 8 },
  smallBtnText: { fontFamily: TYPEWRITER, fontSize: 13, fontWeight: 'bold', color: INK },
  dangerBtn: { backgroundColor: STAMP_RED, borderColor: STAMP_RED },
  stamp: { borderWidth: 2, paddingHorizontal: 8, paddingVertical: 1, transform: [{ rotate: '-6deg' }] },
  stampIn: { borderColor: GREEN },
  stampOut: { borderColor: STAMP_RED },
  stampText: { fontFamily: TYPEWRITER, fontWeight: 'bold', fontSize: 13 },
  stampInText: { color: GREEN },
  stampOutText: { color: STAMP_RED },
  empty: { fontFamily: TYPEWRITER, color: PAPER, textAlign: 'center', marginVertical: 24 },
  mono: { fontFamily: TYPEWRITER, fontSize: 12, color: INK, marginTop: 2 },
});
