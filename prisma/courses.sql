-- Tablas del modulo Cursos + RLS. Pegar y ejecutar en el SQL editor de Supabase.
-- CreateTable
CREATE TABLE "Course" (
    "userId" TEXT NOT NULL DEFAULT '',
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "platformUrl" TEXT,
    "credUser" TEXT,
    "credPassword" TEXT,
    "credNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseNode" (
    "id" SERIAL NOT NULL,
    "courseId" INTEGER NOT NULL,
    "parentId" INTEGER,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "learned" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseNode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Course_userId_idx" ON "Course"("userId");

-- CreateIndex
CREATE INDEX "CourseNode_courseId_idx" ON "CourseNode"("courseId");

-- CreateIndex
CREATE INDEX "CourseNode_parentId_idx" ON "CourseNode"("parentId");

-- AddForeignKey
ALTER TABLE "CourseNode" ADD CONSTRAINT "CourseNode_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseNode" ADD CONSTRAINT "CourseNode_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "CourseNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Course" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CourseNode" ENABLE ROW LEVEL SECURITY;
