"""فحص مصحح الإملاء بلا نموذج.  التشغيل: .venv\\Scripts\\python test_dialect.py"""
from pathlib import Path

from dialect import Lexicon, correct, drop_phantoms

lex = Lexicon.load(Path(__file__).with_name("lexicon.txt"), ["فريم"])
liked = {"شلون أكدر أرتب": -1.0, "شالون أكدر أرتب": -1.5}
score = lambda ts: [liked.get(t, -50.0) for t in ts]  # noqa: E731
assert correct("شالون أكدر أرتب", lex, score) == "شلون أكدر أرتب"
# الصوت لا يوافق ⇒ لا تغيير، وعدد الكلمات ثابت دائماً
assert correct("شالون أكدر أرتب", lex, lambda ts: [0.0] + [-99.0] * (len(ts) - 1)) == "شالون أكدر أرتب"
assert len(correct("ذكرني أديس الفاتورة للعميل", lex, lambda ts: [0.0] * len(ts)).split()) == 4
assert lex.known("والشغل") and lex.known("فريم") and not lex.known("بجري")
assert drop_phantoms("اشتركوا في القناة") == "" and drop_phantoms("أريد أنام. شكرا للمشاهدة.") == "أريد أنام."
assert drop_phantoms("لا لا لا لا لا أريد") == "لا أريد"
print("dialect ok")
