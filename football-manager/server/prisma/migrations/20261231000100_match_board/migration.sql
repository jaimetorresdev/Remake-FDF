CREATE TABLE "MatchBoard" (
  "matchId" INTEGER NOT NULL REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "clubId" INTEGER NOT NULL,
  "managerId" INTEGER NOT NULL,
  "formation" TEXT NOT NULL,
  "assignments" TEXT NOT NULL,
  CONSTRAINT "MatchBoard_pkey" PRIMARY KEY ("matchId","clubId")
);
