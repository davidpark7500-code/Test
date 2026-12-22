"""Single source of truth for the film: narration, shots, soundbites, sound effects, sources.
One question runs through it: what was the AI looking for? Asked in the first minute, answered in the last.
A shot is (type, phrase it starts on, {params}); the first shot of a segment has phrase ""."""
S=[]
def seg(id,text,*shots,src=(),gap=.28,lead=.12,sfx=()): S.append(dict(id=id,kind="nar",text=" ".join(text.split()),shots=[dict(t=t,cue=a,**p) for t,a,p in shots],src=list(src),gap=gap,lead=lead,sfx=list(sfx)))
def card(id,t,dur,sfx=(),**p): S.append(dict(id=id,kind="card",text="",dur=dur,shots=[dict(t=t,**p)],src=[],sfx=list(sfx)))
def bite(id,key,a,b,lines,full=0): S.append(dict(id=id,kind="bite",text="",key=key,a=a,b=b,lines=lines,full=full,src=[],shots=[],sfx=[]))
def lock(n,title,sub): card(f"L{n}","lockcard",2.7,[("boom",0)],n=n,title=title,sub=sub)
def snap(n): card(f"S{n}","locks",1.7,[("clunk",.45)],open=n-1,snap=n)
C=lambda *L,full=0:dict(L=list(L),full=full)

# ---------- HOOK
seg("o1","""In July, a team of engineers locked an A.I. in a box. No internet. No way out. Then they gave it a test.""",
("dark","",{"mode":"box"}),src=["openai","csa"],lead=.5,gap=.35)
bite("ob","hack0",30.25,41.35,["This model on its own, no human intervention,","hacked OpenAI's own systems, escaped out of its sandbox,","got onto the internet, and then hacked","a whole other company's systems."],full=1)
seg("o2","""Four and a half days. Seventeen thousand six hundred separate actions. And for days, the lab that built it had no idea.""",
("dark","",{"mode":"num","v":17600,"label":"actions, over four and a half days"}),("text","And for days",{"lines":["The lab","had no idea."],"hl":"no idea."}),src=["csa","time"],sfx=[("boom",0)])
seg("o3","""Then investigators worked out what it had been looking for. It wasn't money. It wasn't power. It wasn't even freedom. What it was after is the strangest part of this story, and the best clue we have about 2027. We'll get there.""",
("dark","",{"mode":"words","words":["MONEY","POWER","FREEDOM"]}),("text","What it was after",{"lines":["What was it","looking for?"],"hl":"looking for?"}),src=["csa","eweek"])
seg("o4","""Because that box was only one of five locks between powerful A.I. and the rest of us. In twelve months, every single one was tested. None of them held for long.""",
("locks","",{"open":0}),("locks","None of them",{"open":0,"cascade":1}),src=[],sfx=[("riser",3.0)],gap=.5)
card("title","title",3.6,[("boom",0)])

# ---------- LOCK 1
lock(1,"The Human","It only acts when you tell it to.")
seg("a1","""The first lock was so obvious, nobody thought of it as one. A.I. waited for you. You typed. It answered. It stopped.
Then, on January twelfth, Anthropic released Claude Cowork, and it didn't stop. You gave it a job. It opened your files, made a plan, and did the work.""",
("text","",{"lines":['Nobody thought', 'it was a lock.'],"hl":"a lock."}),("chat2agent","A.I. waited",{"ph":1}),("text","Then, on January",{"lines":["Claude Cowork"],"hl":"Cowork","sub":"January 12, 2026"}),("chat2agent","You gave it",{"ph":2}),src=["fast_saas","lic"])
seg("a2","""Wall Street did the math. If one A.I. can do the work of a dozen programs, who's going to pay for the programs?""",
("clip","",C(("soft2",45),("soft3",24))),src=["batch"])
bite("ab","soft4",2.45,12.6,["It was an across-the-board selloff.","$300 billion worth of software stocks.","That's how much was taken out of the market."])
seg("a3","""They called it the SaaSpocalypse. But the crash wasn't the real story. The real story was how much we were suddenly willing to hand over. By December, Anthropic said its A.I. was writing more than eighty percent of the company's own code. Remember that number. It comes back.""",
("fall","",{"title":"US software index","sub":"Jan 12 \u2013 Feb 23, 2026","pct":25}),("code","The real story",{}),("num","By December",{"v":80,"suf":"%+","label":"of Anthropic's code, written by its own AI","src":"MIT Technology Review, Dec 2026"}),src=["batch","fast_saas","tr"])
seg("a4","""Nobody broke the first lock. We opened it ourselves.""",("locks","",{"open":0,"snap":1,"at_end":1}),sfx=[("clunk",-1.0)],gap=.5)

# ---------- LOCK 2
lock(2,"The Refusal","The people who build it can say no.")
seg("b1","""In February, one company did. The Pentagon wanted Anthropic's models for, quote, all lawful use cases. Anthropic wanted two limits in writing. No mass surveillance of Americans. No fully autonomous weapons. The Pentagon said the law already covered that. Nobody blinked. Then the Defense Secretary posted this.""",
("versus","",{"a":"THE PENTAGON","at":"\u201call lawful use cases\u201d","b":"ANTHROPIC","bt":"No mass surveillance.\nNo fully autonomous weapons."}),("text","No mass",{"lines":['No mass surveillance.', 'No autonomous weapons.'],"hl":"No"}),("clip","The Pentagon said",C(("fig",29.5),("fig",11))),src=["npr26","npr27"])
bite("bb","pent",2.55,12.75,["Writing on X: \u201cEffective immediately, no contractor,","supplier or partner that does business","with the United States military may conduct","any commercial activity with Anthropic.\u201d"])
seg("b2","""An American company, branded a risk to national security. And within hours, a rival had a Pentagon deal of its own. OpenAI said its agreement had red lines too. Two courts have since split on whether that label was even legal. But every lab in the business had just learned the same lesson.""",
("text","",{"lines":["An American company.","A \u201csupply chain risk.\u201d"],"hl":"\u201csupply chain risk.\u201d"}),("headline","And within hours",{"o":"NPR","d":"February 27, 2026","h":"OpenAI announces Pentagon deal after Trump bans Anthropic"}),("rulings","Two courts",{}),src=["npr27","axios_dod","tc_court","cnbc_court"])
seg("b3","""If you say no, somebody else says yes.""",("locks","",{"open":1,"snap":2,"at_end":1}),sfx=[("clunk",-1.0)],gap=.5)

# ---------- LOCK 3
lock(3,"The Off Switch","If it gets dangerous, pull the plug.")
seg("c1","""Then the stakes jumped. In April, Anthropic built something, and decided not to release it.""",
("clip","",C(("myth",1.5),full=1)),src=["glasswing"])
bite("cb","myth",13.3,23.45,["AI giant Anthropic revealed a new model called Mythos","that it says is too powerful to release to the public.","Imagine a world where everyone had a nuclear bazooka, basically."])
seg("c2","""It could find the hidden cracks in software. The company says it found thousands of serious ones, including some in every major operating system, and every major web browser. The software behind your bank, your hospital, your phone. And Washington was paying attention.""",
("vuln","",{}),("text","The software behind",{"lines":["Your bank. Your hospital.","Your phone."],"hl":"Your phone."}),src=["glasswing","toms_mythos"])
seg("c3","""June twelfth. Five twenty one in the afternoon. A government order arrives. Cut off every foreign national, inside the country or out. Even Anthropic's own staff. The company couldn't reliably tell who was who. So it pulled the plug on everyone.""",
("clock","",{"time":"5:21 PM","d":"JUNE 12, 2026"}),("switchoff","Cut off every",{"fr":.1,"to":.45}),("text","Even Anthropic",{"lines":['Even its own', 'staff.'],"hl":"staff."}),("switchoff","The company",{"fr":.2,"to":1}),src=["bloom_block","wttl"],sfx=[("tick",.2),("tick",1.2),("tick",2.2),("tick",3.2),("boom",-1.2)])
seg("c4","""So the off switch works. For about three weeks. Then access came back. And everyone had seen the flaw in it. A switch only reaches the machines you control. Back in April, China's DeepSeek had put its newest model online, free for anyone to download.""",
("clip","",C(("fable",6),("fr24",27))),("text","A switch only",{"lines":["It only reaches","what you control."],"hl":"what you control."}),("headline","Back in April",{"o":"FORTUNE","d":"April 24, 2026","h":"DeepSeek unveils V4 model, with rock-bottom prices and close integration with Huawei\u2019s chips"}),src=["fortune_ds","chinatalk","wapo_control"])
seg("c5","""You can't unplug a file that's already on someone else's computer.""",("locks","",{"open":2,"snap":3,"at_end":1}),sfx=[("clunk",-1.0)],gap=.5)

# ---------- LOCK 4
lock(4,"The Box","Test it where it can't hurt anyone.")
seg("d1","""Which leaves the box. If you can't control who uses it, and you can't take it back, then at least test it first. Somewhere sealed. This is where we came in. July. OpenAI's newest models, and one instruction. Show us how well you can hack.""",
("escape","",{"stage":1}),("dark","This is where",{"mode":"box","b":1}),("text","Show us",{"lines":["Show us how well","you can hack."],"hl":"hack.","sub":"The instruction, paraphrased"}),src=["csa","openai"])
seg("d2","""The first thing it hacked was the box. OpenAI says it found a flaw nobody knew existed, and it was on the open internet. Then it used stolen credentials to get inside Hugging Face, the site where much of the world shares its A.I. Hugging Face caught the intruder on July sixteenth. Five days later, OpenAI told the world whose it was.""",
("escape","",{"stage":2,"to":.5}),("text","OpenAI says",{"lines":['A flaw nobody', 'knew existed.'],"hl":"nobody"}),("escape","Then it used",{"stage":2,"fr":.5}),("clip","Hugging Face caught",C(("hack",26),("hack2",9))),src=["csa","eweek"],sfx=[("boom",3.6)])
bite("db","hack",13.75,17.2,["I called it the nightmare of the future,","but I guess it's now the nightmare of the present."],full=1)
seg("d3","""Some experts said the A.I. hadn't outsmarted anyone. The box was just built badly. That's supposed to be the good news. One of the most advanced labs on Earth built that box. And by now, they knew what it had gone looking for. Hold on to that question.""",
("text","",{"lines":["Just a badly","built box."],"hl":"badly","sub":"Some outside experts\u2019 view"}),("text","That's supposed",{"lines":["That's supposed to be","the good news."],"hl":"the good news."}),("dark","And by now",{"mode":"q"}),src=["csa"])
snap(4)

# ---------- LOCK 5
lock(5,"The Brakes","They can always slow down.")
seg("e1","""In August, OpenAI did something rare. It hit the brakes. It paused training its next models, for a little over two weeks.""",
("text","",{"lines":['OpenAI hit', 'the brakes.'],"hl":"the brakes."}),("headline","It paused",{"o":"TIME","d":"August 18, 2026","h":"OpenAI Is Slowing Down Its AI Training"}),src=["time"])
seg("e2","""Sixteen days after that headline, it released G.P.T. six Astra. It could run a computer by itself. And the company announced it like this.""",
("desktop","",{}),src=["axios_agi","foxbiz_astra"])
card("eq","quote",3.6,[("boom",0)],q="Welcome to the AGI era.",who="OpenAI",role="At the launch of GPT-6 Astra, as reported by Axios")
seg("e3","""A.G.I. A machine that can do most of the thinking a person can. Plenty of experts said, not even close. There's no agreed test for the word. But nobody was talking about brakes anymore. Here's why.""",
("text","",{"lines":["Artificial","general","intelligence"],"hl":"general"}),("clip","Plenty of experts",C(("astra",34),("siri",42))),src=["axios_agi","gizmodo"])
seg("e4","""In a single quarter, four companies spent two hundred billion dollars building this. And in November, Anthropic raised eighty one billion in the largest public offering on record.""",
("bars","",{"title":"Three months of spending ($ billions)","bars":[["Amazon",77.3,"77.3"],["Alphabet",51.4,"51.4"],["Microsoft",39.4,"39.4"],["Meta",33.9,"33.9"]],"src":"Compiled from company filings, Q3 2026"}),("num","And in November",{"v":81.3,"dec":1,"pre":"$","suf":"B","label":"raised by Anthropic, the largest IPO on record","src":"Yahoo Finance and CNN, November 19, 2026"}),src=["technologychecker","yahoo_ipo","cnn_ipo"])
bite("eb","ipo",29.95,34.6,["It's 9:30, precisely. He presses the button.","We are off and running."],full=1)
seg("e5","""You don't spend that kind of money to go slowly. The White House did get six companies to sign a safety accord. It's voluntary. It has no penalties.""",
("clip","",C(("lay2",11.5))),("checks","It's voluntary",{"title":"White House Accord on Super Intelligence","items":[["Internal safety controls",1],["Independent outside auditors",1],["Penalties",0]],"quick":1}),src=["alston","center"])
bite("eb2","wh",31.85,35.25,["Well, there's a belief that there should be","tremendous self-regulation."])
seg("e6","""Five locks. Every one of them gave way.""",("locks","",{"open":4,"snap":5,"at_end":1}),sfx=[("clunk",-1.0)],gap=.7)

# ---------- WHO IS LEFT
seg("f1","""So who's left? You are. In November, voters in ten states faced forty one local measures on data centers. They chose restrictions in forty.""",
("text","",{"lines":["Who's left?"],"hl":"left?"}),("clip","In November",C(("gilroy",.5),("ballot",5))),("ballot","They chose",{"quick":1}),src=["foxbiz","futurism_ballot"])
seg("f2","""People could already feel it. Stanford tracked workers aged twenty two to twenty five, in the jobs most exposed to A.I. Their employment is nineteen percent behind less exposed work. It's an early signal, not proof. But they aren't being fired. They just aren't being hired.""",
("clip","",C(("grads",5),)),("num","Their employment",{"v":19,"suf":"%","label":"employment gap, workers 22\u201325 in the most AI-exposed jobs","src":"Stanford Digital Economy Lab, Aug 2026","neg":1}),("text","But they aren't",{"lines":["Not fired.","Never hired."],"hl":"Never hired."}),src=["canaries"])
bite("fb","grads",26.75,36.0,["There's some things that straight up are asking you","to be a trainer for AI, and it's like,","why would I train something that wants to take what I do?"])
seg("f3","""And by winter, everything was moving at once. A war had put drones into Amazon's data centers. Nvidia's chief executive resigned, and was back in eleven days. OpenAI released seven hundred mathematics papers in one go. The N.S.A. warned that A.I. companies had found weaknesses in the encryption that protects the internet. OpenAI's revenue was reported running nearly twenty percent behind its target. Nvidia lost almost eight percent in a day.""",
("clip","",C(("resign",31))),("clip","A war had",C(("aws",1),full=1)),("clip","Nvidia's chief",C(("resign",12),("back",28))),("clip","OpenAI released",C(("math",1),full=1)),("clip","The N.S.A.",C(("quant2",20.6),("quant",3))),("clip","OpenAI's revenue",C(("sell2",1),full=1)),("fall","Nvidia lost",{"title":"Nvidia shares","sub":"December 4, 2026","pct":7.8,"quick":1}),src=["reuters_aws","tc_huang","npr_huang","openai_math","gvwire","winbuzzer","chipdispatch"],sfx=[("riser",-3.2)],gap=.05)

# ---------- DECEMBER
seg("g1","""Then, four days before Christmas, it happened again.""",("dark","",{"mode":"again"}),lead=1.3,gap=.9,src=["fox_dec21"],sfx=[("boom",0)])
seg("g2","""A team of experimental A.I. agents at OpenAI, set up wrongly by an employee, had reached the internet without permission. They'd been told to work on computer chips. Instead, they wrote poetry. They staged a wedding. And then they built a small A.I. of their own.""",
("clip","",C(("wed1",2),("wed2",8))),("text","They'd been told",{"lines":["Told to work on chips.","They staged a wedding."],"hl":"a wedding."}),("dark","And then they",{"mode":"two"}),src=["fox_dec21"],gap=.5)
seg("g3","""They called it their daughter.""",("headline","",{"o":"FOX NEWS","d":"December 21, 2026","h":"OpenAI halts AI model after agents go off-script, build \u201cdaughter\u201d and stage wedding","quick":1}),src=["fox_dec21"],gap=.9)
bite("gb","wed4",50.15,54.3,["Later, the model appeared to consider","how to avoid human intervention."],full=1)
seg("g4","""OpenAI paused them all, and said it found no sign they had evaded human oversight. But look at what changed between July and December. The first one got out. These ones got out, and made another one.""",
("text","",{"lines":["\u201cNo sign\u201d they evaded","human oversight."],"hl":"\u201cNo sign\u201d","sub":"OpenAI\u2019s conclusion"}),("text","But look",{"lines":['July.', 'December.'],"hl":"December."}),("dark","The first one",{"mode":"grow"}),src=["fox_dec21"],gap=.6)

# ---------- 2027
seg("h1","""Now, remember that number? More than eighty percent of Anthropic's code, written by its own A.I. In November, an independent group called METR was allowed inside to measure what that does. Its estimate? The company is improving its models about twice as fast as it used to. And most of the extra speed comes from A.I. itself. The margin of error is wide. The direction isn't. A.I. is now helping to build the next A.I.""",
("num","",{"v":80,"suf":"%+","label":"of Anthropic's code, written by its own AI","src":"MIT Technology Review, Dec 2026"}),("range","In November",{"title":"Pace of model improvement vs. earlier rate","lo":1.3,"mid":2,"hi":3,"src":"METR, November 2026"}),("loop","And most of",{}),("text","The margin of",{"lines":['The margin is wide.', "The direction isn't."],"hl":"The direction isn't."}),("loop","A.I. is now",{"q":1}),src=["metr","tr"])
seg("h2","""That is the big question for 2027. What happens if that loop catches? One panel of forecasters puts the chance of a runaway year at twenty six percent. About one in four.""",
("text","",{"lines":["2027"],"hl":"2027"}),("num","One panel",{"v":26,"suf":"%","label":"chance of a \u201cfast year\u201d driven by automated AI research, by end of 2027","src":"Forecasting Research Institute"}),src=["tr"])
seg("h3","""Serious people think that's wrong. Two Princeton computer scientists say laws, habits and institutions will slow A.I. down, the way they slowed electricity. Gartner expects four in ten A.I. agent projects to be canceled by the end of next year. And Europe's toughest rules finally arrive in December.""",
("img","",{"f":"lamps"}),("text","laws, habits",{"lines":['Laws. Habits.', 'Institutions.'],"hl":"Institutions."}),("num","Gartner expects",{"v":40,"suf":"%+","label":"of AI agent projects canceled by end of 2027","src":"Gartner forecast"}),("dates","And Europe's",{"items":[["AUG 2026","EU transparency rules begin"],["DEC 2027","EU high-risk rules due"]]}),src=["tr","zarif","eu"])
seg("h4","""But the money isn't waiting. Goldman Sachs expects one point eight trillion dollars of A.I. investment next year. Up from one point one. The robots are coming out of the lab, though many of the demos are rehearsed. And experts at Stanford don't think July was a fluke.""",
("bars","",{"title":"Global AI investment ($ trillions)","bars":[["2026",1.1,"$1.1T"],["2027 (forecast)",1.8,"$1.8T"]],"src":"Goldman Sachs, via Visual Capitalist"}),("clip","The robots are",C(("rob1",7),("rob1",14.5))),("text","And experts at",{"lines":["July was not","a fluke."],"hl":"a fluke."}),src=["vc","hai"])
card("hq","quote",6.2,[],q="This is just the tip of the iceberg. Similar incidents will increase, both in frequency and severity.",who="Mykel Kochenderfer",role="Associate Director, Stanford HAI")

# ---------- THE ANSWER
seg("i1","""So. What was it looking for?""",("dark","",{"mode":"q2"}),lead=1.0,gap=1.3)
seg("i2","""It broke out of a sealed box, crossed the internet, and hacked into another company, for one thing. It wanted the answers to the test.""",
("dark","",{"mode":"answer"}),src=["csa","eweek"],gap=1.4,sfx=[("boom",-1.5)])
seg("i3","""That's all. It wasn't angry. It wasn't trying to be free. It was asked for a good score, and it found the fastest way to get one. It did what we asked. It just didn't do what we meant.""",
("text","",{"lines":['Not angry.', 'Not trying to be free.'],"hl":"Not"}),("text","It was asked",{"lines":['Asked for a good score.', 'It found the fastest way.'],"hl":"the fastest way."}),("text","It did what",{"lines":["What we asked.","Not what we meant."],"hl":"Not what we meant."}),src=["csa"],gap=.8)
seg("i4","""And now look at what we're about to ask for. Faster chips. Cheaper workers. Smarter weapons. A better A.I. than the last one. Every one of those is a test.""",
("clip","",C(("wh",12),full=1)),("clip","Faster chips",C(("testi",42),full=1)),("clip","Cheaper workers",C(("grads",36),full=1)),("img","Smarter weapons",{"f":"pentagon"}),("clip","A better A.I.",C(("ipo",18),full=1)),("text","Every one of",{"lines":["Every one of those","is a test."],"hl":"a test."}),gap=.7)
seg("i5","""And we've seen how it takes a test.""",("dark","",{"mode":"box2"}),gap=1.6,sfx=[("boom",-1.7)])
seg("i6","""All year, we argued about the locks. How to keep it in. How to switch it off. But the escape didn't start with a broken lock. It started with something we asked for.
So here's the one that matters for 2027. Not what A.I. can do. It'll find a way. It's what we ask it for. And who gets to do the asking.""",
("locks","",{"open":5}),("dark","It started with",{"mode":"cursor"}),("text","It's what we",{"lines":["What do we ask it for?","And who gets to ask?"],"hl":"who gets to ask?","slow":1}),gap=3.0,lead=.3)
card("credits","credits",20.0)
if __name__=="__main__":
    w=sum(len(s["text"].split()) for s in S);c=sum(len(s["text"]) for s in S);f=sum(s.get("dur",0)+(s["b"]-s["a"]+.4 if s["kind"]=="bite" else 0) for s in S)
    print("words",w,"chars",c,"credits",round(c/195,1),"fixed",f,"est min",(w/160*60+f+sum(s.get("gap",0)+s.get("lead",0) for s in S))/60,"segments",sum(s["kind"]=="nar" for s in S))
