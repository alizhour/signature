"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Card,
  Chip,
  CircularProgress,
  Divider,
  List,
  ListItem,
  ListItemText,
  Stack,
  CardContent,
  Typography,
  Button,
} from "@mui/material";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import DraftsOutlinedIcon from "@mui/icons-material/DraftsOutlined";
import MarkEmailReadOutlinedIcon from "@mui/icons-material/MarkEmailReadOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import { fetchEnvelopes, type EnvelopeDto } from "@/lib/api/envelopesApi";
import { fetchDocuments, type DocumentDto } from "@/lib/api/documentsApi";

export default function DashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [envelopes, setEnvelopes] = useState<EnvelopeDto[]>([]);
  const [documents, setDocuments] = useState<DocumentDto[]>([]);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const [envs, docs] = await Promise.all([fetchEnvelopes(), fetchDocuments()]);
        setEnvelopes(envs);
        setDocuments(docs);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load overview.");
      } finally {
        setLoading(false);
      }
    };
    run();
  }, []);

  const documentsById = useMemo(
    () =>
      documents.reduce<Record<string, DocumentDto>>((acc, d) => {
        acc[d.id] = d;
        return acc;
      }, {}),
    [documents],
  );

  const overviewStats = useMemo(() => {
    const drafts = envelopes.filter((e) => e.status === "draft").length;
    const sent = envelopes.filter((e) => e.status === "sent").length;
    const completed = envelopes.filter((e) => e.status === "completed").length;
    const completionRate = envelopes.length
      ? Math.round((completed / envelopes.length) * 100)
      : 0;
    return { drafts, sent, completed, completionRate };
  }, [envelopes]);

  const recentEnvelopes = useMemo(
    () =>
      [...envelopes]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5),
    [envelopes],
  );

  const cards = [
    {
      title: "Documents",
      description: "Upload PDFs and place signature fields. One document per envelope.",
      icon: DescriptionOutlinedIcon,
      path: "/dashboard/documents",
      cta: "Manage documents",
    },
    {
      title: "Envelopes",
      description: "Send documents for signature and track status.",
      icon: SendOutlinedIcon,
      path: "/dashboard/envelopes",
      cta: "View envelopes",
    },
  ];

  return (
    <Box>
      <Typography variant="h4" fontWeight={700} sx={{ mb: 1 }}>
        Overview
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        See signing activity, email delivery, and completion progress at a glance.
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 3 }}>
        {[
          {
            label: "Documents",
            value: documents.length,
            icon: <DescriptionOutlinedIcon fontSize="small" />,
          },
          {
            label: "Draft envelopes",
            value: overviewStats.drafts,
            icon: <DraftsOutlinedIcon fontSize="small" />,
          },
          {
            label: "Emails sent",
            value: envelopes.filter((e) => Boolean(e.emailSentAt)).length,
            icon: <MarkEmailReadOutlinedIcon fontSize="small" />,
          },
          {
            label: "Pending signatures",
            value: overviewStats.sent,
            icon: <SendOutlinedIcon fontSize="small" />,
          },
          {
            label: "Completed",
            value: `${overviewStats.completed} (${overviewStats.completionRate}%)`,
            icon: <CheckCircleOutlineIcon fontSize="small" />,
          },
        ].map((stat) => (
          <Card key={stat.label} variant="outlined" sx={{ flex: "1 1 220px", borderRadius: 2.5 }}>
            <CardContent sx={{ py: 2.25 }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
                {stat.icon}
                <Typography variant="body2" color="text.secondary">
                  {stat.label}
                </Typography>
              </Stack>
              <Typography variant="h5" fontWeight={700}>
                {stat.value}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>

      <Card variant="outlined" sx={{ borderRadius: 2.5, mb: 4 }}>
        <CardContent>
          <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>
            Recent Envelope Activity
          </Typography>
          {loading ? (
            <Box sx={{ py: 3, display: "flex", justifyContent: "center" }}>
              <CircularProgress size={24} />
            </Box>
          ) : recentEnvelopes.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No envelope activity yet.
            </Typography>
          ) : (
            <List disablePadding>
              {recentEnvelopes.map((env, index) => (
                <Box key={env.id}>
                  <ListItem disableGutters sx={{ py: 1 }}>
                    <ListItemText
                      primary={
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Typography fontWeight={600}>
                            {documentsById[env.documentId]?.name ?? env.documentId}
                          </Typography>
                          <Chip
                            size="small"
                            label={env.status}
                            color={
                              env.status === "draft"
                                ? "default"
                                : env.status === "sent"
                                  ? "primary"
                                  : "success"
                            }
                            variant={env.status === "draft" ? "outlined" : "filled"}
                          />
                        </Stack>
                      }
                      secondary={
                        env.submittedAt
                          ? `To ${env.recipientName || env.recipientEmail || "recipient"} • Sent ${env.emailSentAt ? new Date(env.emailSentAt).toLocaleString() : "n/a"} • Submitted ${new Date(env.submittedAt).toLocaleString()}`
                          : env.emailSentAt
                            ? `To ${env.recipientName || env.recipientEmail || "recipient"} • Sent ${new Date(env.emailSentAt).toLocaleString()}`
                            : `Created ${new Date(env.createdAt).toLocaleString()}`
                      }
                    />
                  </ListItem>
                  {index < recentEnvelopes.length - 1 && <Divider />}
                </Box>
              ))}
            </List>
          )}
        </CardContent>
      </Card>

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
        {cards.map(({ title, description, icon: Icon, path, cta }) => (
          <Box key={path} sx={{ flex: { xs: "1 1 100%", sm: "1 1 calc(50% - 12px)" }, minWidth: 0 }}>
            <Card
              variant="outlined"
              sx={{
                height: "100%",
                borderRadius: 3,
                borderColor: "divider",
                transition: "box-shadow 0.2s, border-color 0.2s",
                "&:hover": {
                  boxShadow: 2,
                  borderColor: "primary.main",
                },
              }}
            >
              <CardContent sx={{ p: 3 }}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: 2,
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    mb: 2,
                  }}
                >
                  <Icon />
                </Box>
                <Typography variant="h6" fontWeight={600} gutterBottom>
                  {title}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {description}
                </Typography>
                <Button
                  variant="text"
                  endIcon={<ArrowForwardIcon />}
                  onClick={() => router.push(path)}
                  sx={{ px: 0, fontWeight: 600 }}
                >
                  {cta}
                </Button>
              </CardContent>
            </Card>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
