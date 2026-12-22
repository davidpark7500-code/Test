"""News footage: which broadcast clips replace which shots, and which play with their own sound.
Clip files are W/news/<key>.mp4 (55 s each, fetched from the Internet Archive TV News collection by the ids in FOOTAGE.md)."""
SRC={"hack0":("CNN","July 22, 2026"),"hack":("CNN","July 22, 2026"),"hack2":("BBC NEWS","July 22, 2026"),"soft2":("BBC NEWS","February 4, 2026"),"soft3":("CNBC","February 6, 2026"),
"soft4":("FOX BUSINESS","February 4, 2026"),"pent":("BBC NEWS","February 27, 2026"),"fig":("NBC BAY AREA","March 5, 2026"),"suit":("CNBC","April 17, 2026"),"aws":("FOX BUSINESS","March 3, 2026"),
"myth":("ABC NEWS","April 9, 2026"),"fable":("KTVU FOX 2","June 13, 2026"),"fr24":("FRANCE 24","June 18, 2026"),"slow":("CNBC","August 25, 2026"),"astra":("CNBC","September 8, 2026"),
"siri":("BBC NEWS","September 16, 2026"),"lay2":("KTVU FOX 2","September 29, 2026"),"wh":("C-SPAN","September 29, 2026"),"math":("FOX BUSINESS","October 9, 2026"),"gilroy":("KPIX, CBS BAY AREA","September 14, 2026"),
"ballot":("FOX NEWS","November 4, 2026"),"grads":("ABC7 NEWS","May 15, 2026"),"resign":("KPIX, CBS BAY AREA","November 12, 2026"),"ipo":("FOX BUSINESS","November 19, 2026"),"back":("CNN","November 23, 2026"),
"testi":("C-SPAN","December 3, 2026"),"testi2":("C-SPAN","December 3, 2026"),"housef":("C-SPAN","December 3, 2026"),"sell2":("BLOOMBERG TV","December 4, 2026"),"quant2":("CNBC","December 3, 2026"),"quant":("BBC NEWS","December 4, 2026"),
"wed1":("ABC NEWS","December 21, 2026"),"wed2":("CNN","December 21, 2026"),"wed4":("CNN","December 21, 2026"),"rob1":("DW","September 20, 2026"),"rob2":("DW","September 20, 2026")}
# crop w:h:x:y of the picture inside the recording; everything ends up 1280x720
BOX=dict.fromkeys(["hack2","fable","wh","lay2","testi","testi2","housef"],"528:360:0:60");BOX["sell2"]="656:369:80:30"
# (segment, shot number) -> clips that share the shot's time equally: (key, start second)
OV={("open3",1):[("soft4",3),("ipo",14)],("open3",2):[("gilroy",.5)],("open3",3):[("math",1)],("open3",4):[("grads",27)],
("c1b",1):[("soft2",45),("soft3",24)],("c2b",1):[("fig",29.5),("fig",11),("fig",19)],("c2c",0):[("suit",26)],("c2d",1):[("aws",1)],
("c3b",1):[("myth",15)],("c3e",0):[("fable",6),("fr24",27)],("c4d",1):[("hack",26),("hack2",9)],("c5c",1):[("siri",6),("siri",42)],
("c5d",0):[("lay2",11.5),("wh",10)],("c5e",0):[("math",9),("math",18)],("c6b",1):[("gilroy",20)],("c6c",0):[("ballot",5)],
("c6e",1):[("grads",36)],("c6e",2):[("grads",5)],("c7a",0):[("resign",12),("resign",31)],("c7a",1):[("resign",39)],("c7a",2):[("ipo",12)],
("c7a2",0):[("back",6),("back",28)],("c7a2",1):[("testi",42),("housef",4)],("c7b",1):[("sell2",1)],("c7c",0):[("quant2",20.6),("quant",3)],
("c7c2",0):[("wed1",2),("wed2",8)],("c8f",0):[("rob1",7),("rob2",1)],("c8f",1):[("rob1",14.5),("rob2",27),("rob1",37)],("c8h",0):[("gilroy",7),("gilroy",28)],
("end1",0):[("wh",12),("myth",1)],("end1",1):[("fig",29.5)],("end1",2):[("ballot",5)],("end2",0):[("rob1",38),("ipo",17),("grads",25),("wh",2)]}
# soundbites, played after a segment (or before, "<"): segment -> (key, from, to, caption lines)
BITES={"open2":("hack0",30.25,41.35,["This model on its own, no human intervention,","escaped out of its sandbox, got onto the internet,","and then hacked a whole other company's systems."]),
"c1b":("soft4",2.45,12.6,["It was an across-the-board selloff.","$300 billion worth of software stocks.","That's how much was taken out of the market."]),
"c2b":("pent",2.55,12.75,["Writing on X: \u201cEffective immediately, no contractor,","supplier or partner that does business","with the United States military may conduct","any commercial activity with Anthropic.\u201d"]),
"c3a":("myth",8.45,23.45,["This morning, artificial intelligence experts are sounding the alarm","after AI giant Anthropic revealed a new model called Mythos","that it says is too powerful to release to the public.","Imagine a world where everyone had a nuclear bazooka, basically."]),
"c4b":("hack",11.65,17.2,["OK, the sandbox clearly needs some bars here.","And I called it the nightmare of the future,","but I guess it's now the nightmare of the present."]),
"c5b":("astra",32.05,41.6,["NVIDIA CEO Jensen Huang chiming in on this newest model, saying","AGI, which is artificial general intelligence, has arrived.","He congratulates OpenAI on that."]),
"c5d":("wh",31.8,43.95,["Well, there's a belief that there should be","tremendous self-regulation. And we automatically have regulation","with the Department of Justice, the FBI, all of that.","But the self-regulation is very important."]),
"c6b":("gilroy",43.55,54.5,["What's the first thought when you see this construction project?","This is huge for Gilroy, because we're kind of rural, small town.","So you don't see a lot of big construction like this."]),
"c6e":("grads",26.75,36.0,["There's some things that straight up are asking you","to be a trainer for AI, and it's like,","why would I train something that wants to take what I do?"]),
"<c7a":("resign",3.95,7.6,["NVIDIA CEO Jensen Huang just resigned in scandal."]),
"c7a":("ipo",29.95,34.6,["It's 9:30, precisely. He presses the button.","We are off and running."]),
"c7a2":("testi2",4.6,12.9,["Regretfully, I do believe that computers","are being smuggled with our chips in it."]),
"c7c2":("wed4",42.8,54.3,["Don't worry, it gets weirder. The agents also built","a virtual world for a group wedding, and invited the employee.","Later, the model appeared to consider","how to avoid human intervention."]),
"c8f":("rob2",27.0,33.6,["Even the most advanced humanoid robots still struggle","with something as seemingly simple","as folding laundry on their own."])}
SKIP={"c8g"}   # recorded, but left out of this cut
