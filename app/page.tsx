'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { useRAGKnowledgeBase } from '@/lib/ragKnowledgeBase'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { RiChatSmile2Fill, RiSendPlaneFill, RiCloseLine, RiSubtractLine, RiShieldLine, RiVipCrownLine, RiAlarmWarningLine, RiFileUploadLine, RiDeleteBinLine, RiGlobalLine, RiArrowDownSLine, RiAlertLine, RiCheckLine, RiMailLine, RiFileTextLine, RiSkullLine, RiRefreshLine, RiInformationLine } from 'react-icons/ri'

const AGENT_ID = '69986a7c0c34a42cc6b185b9'
const RAG_ID = '69986a67e12ce168202eb856'

interface ChatMessage {
  id: string
  role: 'user' | 'bot'
  content: string
  timestamp: Date
  should_escalate?: boolean
  escalation_reason?: string
  suggested_category?: string
}

interface AdminFormData {
  playerName: string
  email: string
  category: string
  description: string
}

interface AdminFormErrors {
  playerName?: string
  email?: string
  description?: string
}

const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'user',
    content: 'What are the server rules?',
    timestamp: new Date(),
  },
  {
    id: 'sample-2',
    role: 'bot',
    content: 'Here are the main rules for Oh Shit 100x:\n\n1. No hacking or exploiting\n2. No racism or hate speech in chat\n3. No griefing new players at spawn\n4. Base limit is 1 per team\n5. Max team size is 4 players\n6. No roof camping with L96 or Bolty\n7. Respect admins and their decisions\n\nBreaking rules can result in warnings, kicks, or permanent bans.',
    timestamp: new Date(),
    should_escalate: false,
    escalation_reason: '',
    suggested_category: '',
  },
  {
    id: 'sample-3',
    role: 'user',
    content: 'Someone is flying around with aimbot, can you help?',
    timestamp: new Date(),
  },
  {
    id: 'sample-4',
    role: 'bot',
    content: 'That sounds like a serious hacking issue. I can log this, but you should definitely report it directly to the admins with any evidence (screenshots/video) so they can investigate and ban the cheater ASAP.',
    timestamp: new Date(),
    should_escalate: true,
    escalation_reason: 'Player reporting active hacker with aimbot and flying - requires immediate admin intervention',
    suggested_category: 'Report',
  },
]

const parseAgentResponse = (result: any) => {
  try {
    let responseData = result?.response

    if (typeof responseData === 'string') {
      const jsonMatch = responseData.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        responseData = JSON.parse(jsonMatch[0])
      } else {
        return {
          message: responseData,
          should_escalate: false,
          escalation_reason: '',
          suggested_category: '',
        }
      }
    }

    if (responseData?.result) {
      const inner = responseData.result
      if (typeof inner === 'string') {
        try {
          const parsed = JSON.parse(inner)
          responseData = parsed
        } catch {
          responseData = { message: inner }
        }
      } else if (typeof inner === 'object') {
        responseData = inner
      }
    }

    return {
      message: responseData?.message || responseData?.text || 'Hmm, something broke. Try again or contact an admin.',
      should_escalate: responseData?.should_escalate || false,
      escalation_reason: responseData?.escalation_reason || '',
      suggested_category: responseData?.suggested_category || '',
    }
  } catch {
    const text = result?.response?.message || result?.message || result?.response
    return {
      message: typeof text === 'string' ? text : 'Hmm, something broke. Try again or contact an admin.',
      should_escalate: false,
      escalation_reason: '',
      suggested_category: '',
    }
  }
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-2 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-2 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-3 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-4 py-3">
      <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0ms' }} />
      <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '150ms' }} />
      <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  )
}

function QuickReplyChips({ onSelect }: { onSelect: (text: string) => void }) {
  const chips = ['Server Rules', 'VIP Perks', 'VIP+ Perks', 'Report a Player', 'Talk to Admin']
  return (
    <div className="flex flex-wrap gap-2 px-1 py-2">
      {chips.map((chip) => (
        <button
          key={chip}
          onClick={() => onSelect(chip)}
          className="px-3 py-1.5 text-xs font-mono tracking-wide border border-border rounded bg-muted/50 text-foreground hover:bg-primary/20 hover:border-primary hover:shadow-[0_0_8px_rgba(0,255,255,0.2)] transition-all duration-200"
        >
          {chip}
        </button>
      ))}
    </div>
  )
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function HeroSection({ onOpenAdminForm, onOpenChat }: { onOpenAdminForm: () => void; onOpenChat: () => void }) {
  return (
    <section className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden px-4">
      <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: 'linear-gradient(rgba(0,255,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(0,255,255,0.3) 1px, transparent 1px)', backgroundSize: '60px 60px' }} />
      <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-10" style={{ background: 'radial-gradient(circle, hsl(180 100% 50%) 0%, transparent 70%)' }} />
      <div className="absolute bottom-1/3 right-1/4 w-72 h-72 rounded-full opacity-10" style={{ background: 'radial-gradient(circle, hsl(300 80% 50%) 0%, transparent 70%)' }} />
      <div className="relative z-10 text-center max-w-4xl mx-auto">
        <div className="mb-4">
          <Badge variant="outline" className="px-4 py-1 text-xs font-mono tracking-widest border-primary/40 text-primary">
            MODDED RUST SERVER
          </Badge>
        </div>
        <h1 className="font-mono text-5xl sm:text-7xl lg:text-8xl font-bold tracking-wider mb-2" style={{ color: 'hsl(180 100% 50%)', textShadow: '0 0 40px rgba(0,255,255,0.4), 0 0 80px rgba(0,255,255,0.2)' }}>
          OH SHIT 100x
        </h1>
        <h2 className="font-mono text-2xl sm:text-3xl font-semibold tracking-widest mb-6" style={{ color: 'hsl(300 80% 50%)', textShadow: '0 0 30px rgba(255,0,255,0.3)' }}>
          RUST SERVER
        </h2>
        <p className="text-muted-foreground text-base sm:text-lg max-w-xl mx-auto mb-10 tracking-wide">
          Got questions? Our bot has got answers. Click the chat to get started.
        </p>
        <div className="flex flex-wrap justify-center gap-4 mb-12">
          <Button onClick={onOpenChat} className="font-mono tracking-wide shadow-[0_0_15px_rgba(0,255,255,0.3)] hover:shadow-[0_0_25px_rgba(0,255,255,0.5)] transition-all duration-300">
            <RiChatSmile2Fill className="w-4 h-4 mr-2" />
            Open Chat
          </Button>
          <Button variant="outline" onClick={onOpenAdminForm} className="font-mono tracking-wide hover:shadow-[0_0_15px_rgba(255,0,255,0.3)] transition-all duration-300">
            <RiMailLine className="w-4 h-4 mr-2" />
            Contact Admin
          </Button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
          <Card className="bg-card/60 backdrop-blur-[12px] border-border/50 hover:border-primary/50 hover:shadow-[0_0_20px_rgba(0,255,255,0.15)] transition-all duration-300">
            <CardContent className="p-5 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-primary/10 flex items-center justify-center">
                <RiShieldLine className="w-5 h-5 text-primary" />
              </div>
              <h3 className="font-mono text-sm font-semibold tracking-wide text-foreground mb-1">Server Rules</h3>
              <p className="text-xs text-muted-foreground">Know the rules, avoid the bans</p>
            </CardContent>
          </Card>
          <Card className="bg-card/60 backdrop-blur-[12px] border-border/50 hover:border-secondary/50 hover:shadow-[0_0_20px_rgba(255,0,255,0.15)] transition-all duration-300">
            <CardContent className="p-5 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-secondary/10 flex items-center justify-center">
                <RiVipCrownLine className="w-5 h-5 text-secondary" />
              </div>
              <h3 className="font-mono text-sm font-semibold tracking-wide text-foreground mb-1">VIP Perks</h3>
              <p className="text-xs text-muted-foreground">Exclusive perks for supporters</p>
            </CardContent>
          </Card>
          <Card className="bg-card/60 backdrop-blur-[12px] border-border/50 hover:border-destructive/50 hover:shadow-[0_0_20px_rgba(255,60,60,0.15)] transition-all duration-300">
            <CardContent className="p-5 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-destructive/10 flex items-center justify-center">
                <RiAlarmWarningLine className="w-5 h-5 text-destructive" />
              </div>
              <h3 className="font-mono text-sm font-semibold tracking-wide text-foreground mb-1">Report Players</h3>
              <p className="text-xs text-muted-foreground">Help keep the server clean</p>
            </CardContent>
          </Card>
        </div>
      </div>
      <div className="absolute bottom-8 z-10 animate-bounce">
        <RiArrowDownSLine className="w-6 h-6 text-muted-foreground" />
      </div>
    </section>
  )
}

function KnowledgeBaseSection() {
  const { documents, loading, error, fetchDocuments, uploadDocument, removeDocuments, crawlSite } = useRAGKnowledgeBase()
  const [crawlUrl, setCrawlUrl] = useState('')
  const [crawlLoading, setCrawlLoading] = useState(false)
  const [crawlMessage, setCrawlMessage] = useState('')
  const [uploadMessage, setUploadMessage] = useState('')
  const [deleteMessage, setDeleteMessage] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [initialFetched, setInitialFetched] = useState(false)

  useEffect(() => {
    if (!initialFetched) {
      fetchDocuments(RAG_ID)
      setInitialFetched(true)
    }
  }, [initialFetched, fetchDocuments])

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadMessage('')
    const result = await uploadDocument(RAG_ID, file)
    if (result.success) {
      setUploadMessage(`Uploaded "${file.name}" successfully.`)
    } else {
      setUploadMessage(`Upload failed: ${result.error || 'Unknown error'}`)
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDelete = async (fileName: string) => {
    setDeleteMessage('')
    const result = await removeDocuments(RAG_ID, [fileName])
    if (result.success) {
      setDeleteMessage(`Deleted "${fileName}" successfully.`)
    } else {
      setDeleteMessage(`Delete failed: ${result.error || 'Unknown error'}`)
    }
  }

  const handleCrawl = async () => {
    if (!crawlUrl.trim()) return
    setCrawlLoading(true)
    setCrawlMessage('')
    const result = await crawlSite(RAG_ID, crawlUrl.trim())
    if (result.success) {
      setCrawlMessage(`Crawled "${crawlUrl}" successfully.`)
      setCrawlUrl('')
      await fetchDocuments(RAG_ID)
    } else {
      setCrawlMessage(`Crawl failed: ${result.error || 'Unknown error'}`)
    }
    setCrawlLoading(false)
  }

  const docList = Array.isArray(documents) ? documents : []

  return (
    <section className="py-16 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <Badge variant="outline" className="px-4 py-1 text-xs font-mono tracking-widest border-primary/40 text-primary mb-4">
            ADMIN ZONE
          </Badge>
          <h2 className="font-mono text-2xl sm:text-3xl font-bold tracking-wider text-foreground mb-2">Knowledge Base Management</h2>
          <p className="text-muted-foreground text-sm">Upload documents, crawl websites, and manage the bot&apos;s knowledge</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="bg-card/60 backdrop-blur-[12px] border-border/50">
            <CardHeader className="pb-4">
              <CardTitle className="font-mono text-base tracking-wide flex items-center gap-2">
                <RiFileUploadLine className="w-4 h-4 text-primary" />
                Upload Document
              </CardTitle>
              <CardDescription className="text-xs">PDF, DOCX, or TXT files</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="kb-file-upload"
                />
                <Button
                  variant="outline"
                  className="w-full font-mono text-xs tracking-wide"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                >
                  {loading ? <><Spinner className="mr-2 w-3 h-3" /> Uploading...</> : <><RiFileUploadLine className="mr-2 w-4 h-4" /> Choose File</>}
                </Button>
              </div>
              {uploadMessage && (
                <p className={cn('text-xs', uploadMessage.includes('failed') ? 'text-destructive' : 'text-primary')}>
                  {uploadMessage}
                </p>
              )}
              <Separator className="my-2" />
              <div>
                <Label className="text-xs font-mono tracking-wide text-muted-foreground mb-2 block">Crawl Website URL</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="https://example.com"
                    value={crawlUrl}
                    onChange={(e) => setCrawlUrl(e.target.value)}
                    className="text-xs bg-input/50"
                  />
                  <Button
                    size="sm"
                    onClick={handleCrawl}
                    disabled={crawlLoading || !crawlUrl.trim()}
                    className="font-mono text-xs tracking-wide shrink-0"
                  >
                    {crawlLoading ? <Spinner className="w-3 h-3" /> : <RiGlobalLine className="w-4 h-4" />}
                  </Button>
                </div>
                {crawlMessage && (
                  <p className={cn('text-xs mt-2', crawlMessage.includes('failed') ? 'text-destructive' : 'text-primary')}>
                    {crawlMessage}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card/60 backdrop-blur-[12px] border-border/50">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="font-mono text-base tracking-wide flex items-center gap-2">
                  <RiFileTextLine className="w-4 h-4 text-primary" />
                  Documents
                </CardTitle>
                <Button variant="ghost" size="sm" onClick={() => fetchDocuments(RAG_ID)} disabled={loading}>
                  <RiRefreshLine className={cn('w-4 h-4', loading && 'animate-spin')} />
                </Button>
              </div>
              <CardDescription className="text-xs">{docList.length} document{docList.length !== 1 ? 's' : ''} in knowledge base</CardDescription>
            </CardHeader>
            <CardContent>
              {error && <p className="text-xs text-destructive mb-2">{error}</p>}
              {deleteMessage && (
                <p className={cn('text-xs mb-2', deleteMessage.includes('failed') ? 'text-destructive' : 'text-primary')}>
                  {deleteMessage}
                </p>
              )}
              {loading && docList.length === 0 ? (
                <div className="flex items-center justify-center py-8">
                  <Spinner className="w-5 h-5 text-primary" />
                </div>
              ) : docList.length === 0 ? (
                <div className="text-center py-8">
                  <RiFileTextLine className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                  <p className="text-xs text-muted-foreground">No documents yet. Upload one to get started.</p>
                </div>
              ) : (
                <ScrollArea className="h-[200px]">
                  <div className="space-y-2">
                    {docList.map((doc, idx) => (
                      <div key={doc?.id || idx} className="flex items-center justify-between p-2 rounded bg-muted/30 border border-border/30">
                        <div className="flex items-center gap-2 min-w-0">
                          <RiFileTextLine className="w-4 h-4 text-muted-foreground shrink-0" />
                          <span className="text-xs font-mono truncate">{doc?.fileName || 'Unknown'}</span>
                          {doc?.status && (
                            <Badge variant={doc.status === 'active' ? 'default' : 'outline'} className="text-[10px] px-1.5">
                              {doc.status}
                            </Badge>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => doc?.fileName && handleDelete(doc.fileName)}
                          disabled={loading}
                        >
                          <RiDeleteBinLine className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  )
}

function AdminContactModal({
  isOpen,
  onClose,
  prefillCategory,
}: {
  isOpen: boolean
  onClose: () => void
  prefillCategory: string
}) {
  const [formData, setFormData] = useState<AdminFormData>({
    playerName: '',
    email: '',
    category: prefillCategory || '',
    description: '',
  })
  const [errors, setErrors] = useState<AdminFormErrors>({})
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (prefillCategory) {
      setFormData((prev) => ({ ...prev, category: prefillCategory }))
    }
  }, [prefillCategory])

  useEffect(() => {
    if (!isOpen) {
      setSubmitted(false)
      setErrors({})
    }
  }, [isOpen])

  const validate = (): boolean => {
    const newErrors: AdminFormErrors = {}
    if (!formData.playerName.trim()) newErrors.playerName = 'Player name is required'
    if (!formData.email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Invalid email format'
    }
    if (!formData.description.trim()) {
      newErrors.description = 'Description is required'
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = () => {
    if (!validate()) return
    setSubmitted(true)
  }

  const handleReset = () => {
    setFormData({ playerName: '', email: '', category: '', description: '' })
    setErrors({})
    setSubmitted(false)
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="bg-card border-border/50 backdrop-blur-[12px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono tracking-wide text-foreground flex items-center gap-2">
            <RiMailLine className="w-5 h-5 text-primary" />
            Contact Admin
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Fill out the form below to reach the server admins.
          </DialogDescription>
        </DialogHeader>

        {submitted ? (
          <div className="text-center py-8 space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
              <RiCheckLine className="w-7 h-7 text-primary" />
            </div>
            <h3 className="font-mono text-lg font-semibold tracking-wide text-foreground">Got it!</h3>
            <p className="text-sm text-muted-foreground">An admin will get back to you.</p>
            <Button onClick={handleReset} className="font-mono text-xs tracking-wide">
              Close
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <Label htmlFor="admin-player-name" className="text-xs font-mono tracking-wide text-muted-foreground">
                Player Name / In-Game Name *
              </Label>
              <Input
                id="admin-player-name"
                placeholder="YourRustName"
                value={formData.playerName}
                onChange={(e) => setFormData((prev) => ({ ...prev, playerName: e.target.value }))}
                className="mt-1 bg-input/50 text-sm"
              />
              {errors.playerName && <p className="text-xs text-destructive mt-1">{errors.playerName}</p>}
            </div>
            <div>
              <Label htmlFor="admin-email" className="text-xs font-mono tracking-wide text-muted-foreground">
                Email *
              </Label>
              <Input
                id="admin-email"
                type="email"
                placeholder="you@email.com"
                value={formData.email}
                onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                className="mt-1 bg-input/50 text-sm"
              />
              {errors.email && <p className="text-xs text-destructive mt-1">{errors.email}</p>}
            </div>
            <div>
              <Label className="text-xs font-mono tracking-wide text-muted-foreground">
                Issue Category
              </Label>
              <Select value={formData.category} onValueChange={(val) => setFormData((prev) => ({ ...prev, category: val }))}>
                <SelectTrigger className="mt-1 bg-input/50 text-sm">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent className="bg-popover border-border">
                  <SelectItem value="Bug">Bug</SelectItem>
                  <SelectItem value="Report">Report</SelectItem>
                  <SelectItem value="VIP Issue">VIP Issue</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="admin-desc" className="text-xs font-mono tracking-wide text-muted-foreground">
                  Description *
                </Label>
                <span className="text-[10px] text-muted-foreground">{formData.description.length}/500</span>
              </div>
              <Textarea
                id="admin-desc"
                placeholder="Describe your issue in detail..."
                value={formData.description}
                onChange={(e) => {
                  if (e.target.value.length <= 500) {
                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                  }
                }}
                rows={4}
                className="mt-1 bg-input/50 text-sm"
              />
              {errors.description && <p className="text-xs text-destructive mt-1">{errors.description}</p>}
            </div>
            <Button onClick={handleSubmit} className="w-full font-mono tracking-wide shadow-[0_0_15px_rgba(0,255,255,0.3)] hover:shadow-[0_0_25px_rgba(0,255,255,0.5)] transition-all duration-300">
              <RiSendPlaneFill className="w-4 h-4 mr-2" />
              Send to Admins
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ChatPanel({
  isOpen,
  onClose,
  onMinimize,
  onOpenAdminForm,
  useSampleData,
  onAgentActivity,
}: {
  isOpen: boolean
  onClose: () => void
  onMinimize: () => void
  onOpenAdminForm: (category: string) => void
  useSampleData: boolean
  onAgentActivity: (agentId: string | null) => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const sampleLoaded = useRef(false)

  useEffect(() => {
    if (useSampleData && !sampleLoaded.current) {
      setMessages(SAMPLE_MESSAGES)
      sampleLoaded.current = true
    } else if (!useSampleData && sampleLoaded.current) {
      setMessages([])
      sampleLoaded.current = false
    }
  }, [useSampleData])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, isTyping])

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 300)
    }
  }, [isOpen])

  const handleSend = useCallback(async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || isTyping) return

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMsg])
    setInputValue('')
    setIsTyping(true)
    onAgentActivity(AGENT_ID)

    try {
      const result = await callAIAgent(trimmed, AGENT_ID)
      const parsed = parseAgentResponse(result)

      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        role: 'bot',
        content: parsed.message,
        timestamp: new Date(),
        should_escalate: parsed.should_escalate,
        escalation_reason: parsed.escalation_reason,
        suggested_category: parsed.suggested_category,
      }
      setMessages((prev) => [...prev, botMsg])
    } catch {
      const errorMsg: ChatMessage = {
        id: `bot-err-${Date.now()}`,
        role: 'bot',
        content: 'Connection lost. Try again in a sec.',
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setIsTyping(false)
      onAgentActivity(null)
    }
  }, [isTyping, onAgentActivity])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend(inputValue)
    }
  }

  const handleQuickReply = (chip: string) => {
    if (chip === 'Talk to Admin') {
      onOpenAdminForm('')
    } else {
      handleSend(chip)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 sm:inset-auto sm:bottom-4 sm:right-4 sm:w-[400px] sm:h-[600px] z-50 flex flex-col bg-card/95 backdrop-blur-[12px] border border-border/50 sm:rounded-lg overflow-hidden shadow-[0_0_30px_rgba(0,255,255,0.15)]">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-muted/30">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <RiSkullLine className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-mono text-sm font-semibold tracking-wide text-foreground">Oh Shit 100x</h3>
            <div className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
              <span className="text-[10px] text-muted-foreground">Online</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={onMinimize} className="w-8 h-8 p-0">
            <RiSubtractLine className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose} className="w-8 h-8 p-0">
            <RiCloseLine className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && !isTyping && (
          <div className="space-y-3">
            <div className="flex items-start gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                <RiSkullLine className="w-3.5 h-3.5 text-primary" />
              </div>
              <div className="bg-muted/40 rounded-lg rounded-tl-none p-3 max-w-[85%] border border-border/30">
                <p className="text-sm">Yo! Welcome to Oh Shit 100x. What do you need?</p>
              </div>
            </div>
            <QuickReplyChips onSelect={handleQuickReply} />
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id}>
            {msg.role === 'user' ? (
              <div className="flex justify-end">
                <div className="rounded-lg rounded-tr-none p-3 max-w-[85%] border" style={{ backgroundColor: 'hsla(300, 80%, 50%, 0.1)', borderColor: 'hsla(300, 80%, 50%, 0.3)' }}>
                  <p className="text-sm">{msg.content}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-start gap-2">
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                    <RiSkullLine className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <div className="bg-muted/40 rounded-lg rounded-tl-none p-3 max-w-[85%] border border-border/30">
                    {renderMarkdown(msg.content)}
                  </div>
                </div>
                {msg.should_escalate && (
                  <div className="ml-9 p-3 rounded-lg border" style={{ backgroundColor: 'hsla(60, 100%, 50%, 0.05)', borderColor: 'hsla(60, 100%, 50%, 0.3)' }}>
                    <div className="flex items-center gap-2 mb-2">
                      <RiAlertLine className="w-4 h-4" style={{ color: 'hsl(60 100% 50%)' }} />
                      <span className="text-xs font-mono font-semibold tracking-wide" style={{ color: 'hsl(60 100% 50%)' }}>
                        ESCALATION NEEDED
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-2">
                      This one is above my pay grade. Hit up the admins directly.
                    </p>
                    {msg.escalation_reason && (
                      <p className="text-[10px] text-muted-foreground mb-2">
                        Reason: {msg.escalation_reason}
                      </p>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="font-mono text-xs tracking-wide border-accent/50 text-accent hover:bg-accent/10"
                      onClick={() => onOpenAdminForm(msg.suggested_category || '')}
                    >
                      <RiMailLine className="w-3 h-3 mr-1" />
                      Contact Admin
                    </Button>
                  </div>
                )}
                <QuickReplyChips onSelect={handleQuickReply} />
              </div>
            )}
          </div>
        ))}

        {isTyping && (
          <div className="flex items-start gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
              <RiSkullLine className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="bg-muted/40 rounded-lg rounded-tl-none border border-border/30">
              <TypingIndicator />
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-border/50 bg-muted/20 p-3">
        <div className="flex items-center gap-2">
          <Input
            ref={inputRef}
            placeholder="Ask me anything..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isTyping}
            className="text-sm bg-input/50 border-border/50 flex-1"
          />
          <Button
            size="icon"
            onClick={() => handleSend(inputValue)}
            disabled={isTyping || !inputValue.trim()}
            className="shrink-0 shadow-[0_0_10px_rgba(0,255,255,0.2)] hover:shadow-[0_0_20px_rgba(0,255,255,0.4)] transition-all duration-200"
          >
            {isTyping ? <Spinner className="w-4 h-4" /> : <RiSendPlaneFill className="w-4 h-4" />}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ChatFab({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-[0_0_20px_rgba(0,255,255,0.4)] hover:shadow-[0_0_35px_rgba(0,255,255,0.6)] hover:scale-110 transition-all duration-300 animate-pulse"
      title="Need help?"
    >
      <RiChatSmile2Fill className="w-6 h-6" />
    </button>
  )
}

function AgentStatusSection({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    {
      id: AGENT_ID,
      name: 'Oh Shit Support Bot',
      purpose: 'Handles player questions about server rules, VIP perks, and issue routing',
    },
  ]

  return (
    <section className="py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <Card className="bg-card/40 backdrop-blur-[12px] border-border/30">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <RiInformationLine className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs font-mono tracking-wide text-muted-foreground">AGENT STATUS</span>
            </div>
            <div className="space-y-2">
              {agents.map((agent) => (
                <div key={agent.id} className="flex items-center gap-3 p-2 rounded bg-muted/20 border border-border/20">
                  <div className={cn('w-2 h-2 rounded-full shrink-0', activeAgentId === agent.id ? 'bg-accent animate-pulse' : 'bg-primary')}>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-semibold tracking-wide text-foreground truncate">{agent.name}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{agent.purpose}</p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px] ml-auto">
                    {activeAgentId === agent.id ? 'Active' : 'Ready'}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}

export default function Page() {
  const [isChatOpen, setIsChatOpen] = useState(false)
  const [isAdminFormOpen, setIsAdminFormOpen] = useState(false)
  const [prefillCategory, setPrefillCategory] = useState('')
  const [useSampleData, setUseSampleData] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  const handleOpenChat = () => {
    setIsChatOpen(true)
  }

  const handleCloseChat = () => {
    setIsChatOpen(false)
  }

  const handleMinimizeChat = () => {
    setIsChatOpen(false)
  }

  const handleOpenAdminForm = (category: string) => {
    setPrefillCategory(category)
    setIsAdminFormOpen(true)
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground" style={{ backgroundImage: 'linear-gradient(135deg, hsl(260 35% 8%) 0%, hsl(280 30% 10%) 50%, hsl(240 25% 8%) 100%)' }}>
        <div className="fixed top-4 right-4 z-30 flex items-center gap-2">
          <Label htmlFor="sample-toggle" className="text-xs font-mono tracking-wide text-muted-foreground cursor-pointer">
            Sample Data
          </Label>
          <button
            id="sample-toggle"
            role="switch"
            aria-checked={useSampleData}
            onClick={() => setUseSampleData(!useSampleData)}
            className={cn('relative w-10 h-5 rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background', useSampleData ? 'bg-primary' : 'bg-muted')}
          >
            <span className={cn('absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform duration-200', useSampleData && 'translate-x-5')} />
          </button>
        </div>

        <HeroSection onOpenAdminForm={() => handleOpenAdminForm('')} onOpenChat={handleOpenChat} />

        <Separator className="max-w-4xl mx-auto opacity-30" />

        <KnowledgeBaseSection />

        <AgentStatusSection activeAgentId={activeAgentId} />

        {!isChatOpen && (
          <ChatFab onClick={handleOpenChat} />
        )}

        <ChatPanel
          isOpen={isChatOpen}
          onClose={handleCloseChat}
          onMinimize={handleMinimizeChat}
          onOpenAdminForm={handleOpenAdminForm}
          useSampleData={useSampleData}
          onAgentActivity={setActiveAgentId}
        />

        <AdminContactModal
          isOpen={isAdminFormOpen}
          onClose={() => setIsAdminFormOpen(false)}
          prefillCategory={prefillCategory}
        />
      </div>
    </ErrorBoundary>
  )
}
